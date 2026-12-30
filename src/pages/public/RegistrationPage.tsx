import React, { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import MainLayout from "../../components/layout/MainLayout";
import { SEOHead } from "../../components/SEOHead";
import { Button } from "../../components/ui/Button";
import {
  CaregiverRankCode,
  NIGERIAN_STATES_LGA,
  ServiceTierId,
  SubsistenceOption,
} from "../../lib/vacsTypes";
import {
  getStoredReferralAttribution,
  normalizeReferralHandle,
  setStoredReferralAttribution,
} from "../../lib/referralEngine";
import { CORE_ACTIVITIES } from "../../components/care/ActivityTracker";
import {
  ClientAssessmentRecord,
  resolveCanonicalShiftType,
  useVacsData,
} from "../../context/VacsDataContext";
import {
  AlertCircle,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  Gift,
  Home,
  KeyRound,
  Phone,
  ShieldCheck,
  Stethoscope,
  User,
} from "lucide-react";

import { findDispatchHub, useDispatchHubs } from "../../lib/nigeriaLocations";
import { NigeriaLocationSelector } from "../../components/ui/NigeriaLocationSelector";

const SCHEDULE_OPTIONS = [
  "Morning Care (8:00 AM to 4:00 PM WAT)",
  "Afternoon Support (12:00 PM to 8:00 PM WAT)",
  "Night Care (8:00 PM to 6:00 AM WAT)",
  "24-Hour Live-In Care (Full Daily Rotation)",
  "On-Call Home Standby - Call-In (2 to 4 Hr Rapid Dispatch)",
  "Custom Hours (Specify in AM/PM WAT)",
];

const LIVING_SITUATION_OPTIONS = [
  {
    id: "SOLO_STANDBY",
    label: "Lives alone (Call-In standby backup)",
    detail: "Mostly independent. Wants fast 24-hour help ready if needed.",
  },
  {
    id: "WITH_FAMILY_PARTTIME",
    label: "Lives with family (needs daytime help)",
    detail: "Family is home at night. Needs steady daytime care and company.",
  },
  {
    id: "CONTINUOUS_HOME",
    label: "Needs full-day or 24-hour home care",
    detail: "Needs close daily help, safe movement support, or round-the-clock care.",
  },
];

const MOBILITY_LEVEL_OPTIONS = [
  {
    id: "INDEPENDENT_LIGHT",
    label: "Walks on their own with light supervision",
  },
  {
    id: "WALKER_ASSISTED",
    label: "Uses a walker or needs help standing and moving",
  },
  {
    id: "WHEELCHAIR_OR_BED",
    label: "Uses a wheelchair or stays mostly in bed",
  },
];

const FLARE_UP_OPTIONS = [
  {
    id: "RARE_ROUTINE",
    label: "Rarely (steady daily routine is enough)",
  },
  {
    id: "OCCASIONAL_CRISIS",
    label: "Sometimes (wants Call-In standby ready for urgent home support)",
  },
  {
    id: "FREQUENT_INTENSIVE",
    label: "Often (needs close daily or live-in care every week)",
  },
];

const RELATIONSHIPS = [
  "Son",
  "Daughter",
  "Spouse",
  "Sibling",
  "Relative / Guardian",
  "Self (Care Recipient)",
];

const ACCESS_METHODS = [
  "Family / Caregiver Spare Key Handover",
  "Digital Gate or Smart Door Passcode Protocol",
  "Estate Gate Security Clearance + Backup Key Holder",
  "Client Will Open Door (With Family Emergency Backup)",
];

const CLEAN_STATES_LGA = NIGERIAN_STATES_LGA.map((st) =>
  st.replace(/[—–]/g, ":").replace(/\s+:\s+/g, ": ")
);

export default function RegistrationPage() {
  const { submitClientAssessment } = useVacsData();
  const [searchParams] = useSearchParams();
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [submittedRecord, setSubmittedRecord] = useState<ClientAssessmentRecord | null>(null);

  // Referral attribution state
  const [referralCode, setReferralCode] = useState<string>(() => {
    const fromUrl = normalizeReferralHandle(searchParams.get("ref") || "");
    if (fromUrl) return fromUrl;
    return getStoredReferralAttribution()?.handle || "";
  });
  const [referralStatus, setReferralStatus] = useState<{
    state: "idle" | "checking" | "valid" | "invalid";
    handle?: string;
    referrerName?: string;
    message?: string;
  }>({ state: "idle" });

  useEffect(() => {
    const fromUrl = normalizeReferralHandle(searchParams.get("ref") || "");
    if (fromUrl) {
      setStoredReferralAttribution(fromUrl);
      setReferralCode(fromUrl);
    }
  }, [searchParams]);

  useEffect(() => {
    const clean = normalizeReferralHandle(referralCode);
    if (!clean) {
      setReferralStatus({ state: "idle" });
      return;
    }
    let active = true;
    const timer = window.setTimeout(async () => {
      setReferralStatus({ state: "checking" });
      try {
        const res = await fetch(`/api/referrals/resolve/${encodeURIComponent(clean)}`);
        const data = await res.json().catch(() => null);
        if (!active) return;
        if (res.ok && (data?.valid || data?.found)) {
          const canonical = data.referralCode || data.handle || clean;
          const unameLabel = data.username ? ` (@${data.username})` : "";
          setStoredReferralAttribution(canonical);
          setReferralStatus({
            state: "valid",
            handle: canonical,
            referrerName: data.referrerFirstName || data.referrerName || "VACS Partner",
            message: `Referred by ${canonical}${unameLabel} · 5% off your Month 1 bill is active.`,
          });
        } else {
          setReferralStatus({
            state: "invalid",
            message: "We could not find that referral code or username. Check the spelling or leave blank.",
          });
        }
      } catch {
        if (!active) return;
        setReferralStatus({ state: "idle" });
      }
    }, 320);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [referralCode]);

  // Section 1: Care Recipient Details
  const [clientName, setClientName] = useState("");
  const [clientAge, setClientAge] = useState("");
  const [clientGender, setClientGender] = useState("Female");
  const [stateLga, setStateLga] = useState(CLEAN_STATES_LGA[0]);
  const [branchId, setBranchId] = useState("owerri");
  const [address, setAddress] = useState("");
  const [landmark, setLandmark] = useState("");
  const [moveInDate, setMoveInDate] = useState("");

  // Section 2: Primary & Secondary Contacts
  const [contactName, setContactName] = useState("");
  const [contactRelationship, setContactRelationship] = useState(RELATIONSHIPS[0]);
  const [phone, setPhone] = useState("");
  const [whatsappOrEmail, setWhatsappOrEmail] = useState("");
  const [secondaryName, setSecondaryName] = useState("");
  const [secondaryRelationship, setSecondaryRelationship] = useState(RELATIONSHIPS[1]);
  const [secondaryPhone, setSecondaryPhone] = useState("");

  // Section 3: Guided Care Assessment
  const [livingSituation, setLivingSituation] = useState("SOLO_STANDBY");
  const [mobilityLevel, setMobilityLevel] = useState("WALKER_ASSISTED");
  const [flareUpFrequency, setFlareUpFrequency] = useState("OCCASIONAL_CRISIS");
  const [subsistenceOption, setSubsistenceOption] =
    useState<SubsistenceOption>("HOUSEHOLD_MEALS");
  const [privateRestingSpaceConfirmed, setPrivateRestingSpaceConfirmed] = useState(false);
  const [scheduleChoice, setScheduleChoice] = useState(SCHEDULE_OPTIONS[0]);
  const [customSchedule, setCustomSchedule] = useState("");
  const [requestedActivities, setRequestedActivities] = useState<string[]>([
    "Bathing",
    "Meals",
    "Moving",
    "Meds Reminder",
  ]);
  const [homeNotes, setHomeNotes] = useState("");

  // Section 4: Key & Home Access Protocol + External Escalation Contacts
  const [accessMethod, setAccessMethod] = useState(ACCESS_METHODS[0]);
  const [backupKeyHolder, setBackupKeyHolder] = useState("");
  const [accessNotes, setAccessNotes] = useState("");
  const [personalNurseName, setPersonalNurseName] = useState("");
  const [personalNursePhone, setPersonalNursePhone] = useState("");
  const [dieticianName, setDieticianName] = useState("");
  const [preferredHospital, setPreferredHospital] = useState("");
  const [hospitalPhone, setHospitalPhone] = useState("");

  // Section 5: Agreements
  const [nonMedicalAccepted, setNonMedicalAccepted] = useState(false);
  const [advancePaymentAccepted, setAdvancePaymentAccepted] = useState(false);
  const [defaultProtectionAccepted, setDefaultProtectionAccepted] = useState(false);

  const dispatchBranches = useDispatchHubs();
  const branchMeta = findDispatchHub(branchId, dispatchBranches);

  // Internal preliminary tier suggestion for RN review (not displayed as a self-checkout quote)
  const preliminaryRecommendation = useMemo<{
    suggestedTier: ServiceTierId;
    suggestedRank: CaregiverRankCode;
    needsLiveInCheck: boolean;
  }>(() => {
    if (
      livingSituation === "CONTINUOUS_HOME" ||
      scheduleChoice === SCHEDULE_OPTIONS[3] ||
      (mobilityLevel === "WHEELCHAIR_OR_BED" && flareUpFrequency === "FREQUENT_INTENSIVE")
    ) {
      return {
        suggestedTier: "TIER_4",
        suggestedRank: "SCA_I",
        needsLiveInCheck: true,
      };
    }
    if (
      livingSituation === "SOLO_STANDBY" ||
      flareUpFrequency === "OCCASIONAL_CRISIS" ||
      scheduleChoice === SCHEDULE_OPTIONS[4]
    ) {
      return {
        suggestedTier: "TIER_5",
        suggestedRank: "HCA",
        needsLiveInCheck: true,
      };
    }
    if (
      mobilityLevel === "WHEELCHAIR_OR_BED" ||
      flareUpFrequency === "FREQUENT_INTENSIVE" ||
      requestedActivities.length >= 6
    ) {
      return {
        suggestedTier: "TIER_3",
        suggestedRank: "SCA_I",
        needsLiveInCheck: false,
      };
    }
    if (mobilityLevel === "WALKER_ASSISTED" || requestedActivities.length >= 3) {
      return {
        suggestedTier: "TIER_2",
        suggestedRank: "HCA",
        needsLiveInCheck: false,
      };
    }
    return {
      suggestedTier: "TIER_1",
      suggestedRank: "PCA",
      needsLiveInCheck: false,
    };
  }, [
    livingSituation,
    mobilityLevel,
    flareUpFrequency,
    scheduleChoice,
    requestedActivities.length,
  ]);

  const needsLiveInPrep = preliminaryRecommendation.needsLiveInCheck;

  const toggleActivity = (key: string) => {
    setRequestedActivities((prev) =>
      prev.includes(key) ? prev.filter((item) => item !== key) : [...prev, key]
    );
  };

  const resolvedSchedule =
    scheduleChoice === SCHEDULE_OPTIONS[5]
      ? customSchedule.trim() || "Custom Hours (AM/PM WAT)"
      : scheduleChoice;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg("");

    if (!clientName.trim() || clientName.trim().length < 2) {
      return setErrorMsg("Please enter the full name of the person needing home care.");
    }
    if (!clientAge.trim()) {
      return setErrorMsg("Please enter the care recipient's age.");
    }
    if (!address.trim()) {
      return setErrorMsg("Please enter the home residential address.");
    }
    if (!landmark.trim()) {
      return setErrorMsg("Please add a nearby landmark or gate description for our team.");
    }
    if (!contactName.trim()) {
      return setErrorMsg("Please enter the primary family contact or next-of-kin name.");
    }
    if (!phone.trim() || phone.replace(/\D/g, "").length < 10) {
      return setErrorMsg("Please enter a valid Nigerian phone number for the primary contact.");
    }
    if (needsLiveInPrep && !privateRestingSpaceConfirmed) {
      return setErrorMsg(
        "Please confirm whether a private resting space is available if live-in or on-call overnight care is needed."
      );
    }
    if (needsLiveInPrep && (!secondaryName.trim() || !secondaryPhone.trim())) {
      return setErrorMsg(
        "On-call standby and full-time care require a Secondary Next-of-Kin name and phone number."
      );
    }
    if (scheduleChoice === SCHEDULE_OPTIONS[5] && !customSchedule.trim()) {
      return setErrorMsg("Please enter your preferred care hours in AM/PM WAT.");
    }
    if (requestedActivities.length === 0) {
      return setErrorMsg("Please select at least one daily care activity needed at home.");
    }
    if (!nonMedicalAccepted || !advancePaymentAccepted || !defaultProtectionAccepted) {
      return setErrorMsg(
        "Please review and accept all three care, advance payment, and protection terms."
      );
    }

    setLoading(true);
    const livingLabel =
      LIVING_SITUATION_OPTIONS.find((o) => o.id === livingSituation)?.label || livingSituation;
    const mobilityLabel =
      MOBILITY_LEVEL_OPTIONS.find((o) => o.id === mobilityLevel)?.label || mobilityLevel;
    const flareLabel =
      FLARE_UP_OPTIONS.find((o) => o.id === flareUpFrequency)?.label || flareUpFrequency;
    const derivedShift = resolveCanonicalShiftType(
      resolvedSchedule,
      resolvedSchedule,
      preliminaryRecommendation.suggestedTier
    );

    try {
      const saved = await submitClientAssessment({
        clientName: clientName.trim(),
        age: clientAge.trim(),
        gender: clientGender,
        address: address.trim(),
        landmark: landmark.trim(),
        stateLga,
        branchId: branchMeta.id,
        dispatchedBy: branchMeta.label,
        moveInDate: moveInDate.trim(),
        contactName: contactName.trim(),
        contactRelationship,
        phone: phone.trim(),
        whatsappOrEmail: whatsappOrEmail.trim(),
        secondaryName: secondaryName.trim(),
        secondaryRelationship,
        secondaryPhone: secondaryPhone.trim(),
        personalNurseName: personalNurseName.trim(),
        personalNursePhone: personalNursePhone.trim(),
        dieticianName: dieticianName.trim(),
        preferredHospital: preferredHospital.trim(),
        hospitalPhone: hospitalPhone.trim(),
        serviceTier: preliminaryRecommendation.suggestedTier,
        preferredRank: preliminaryRecommendation.suggestedRank,
        shiftType: derivedShift,
        preferredSchedule: resolvedSchedule,
        requestedActivities,
        subsistenceOption,
        episodeBlock: "STANDBY_ONLY",
        privateRestingSpaceConfirmed,
        homeNotes: homeNotes.trim(),
        careAssessment: {
          livingSituation,
          livingSituationLabel: livingLabel,
          mobilityLevel,
          mobilityLevelLabel: mobilityLabel,
          flareUpFrequency,
          flareUpFrequencyLabel: flareLabel,
          suggestedTier: preliminaryRecommendation.suggestedTier,
        },
        accessProtocol: {
          method: accessMethod,
          backupHolder: backupKeyHolder.trim(),
          notes: accessNotes.trim(),
        },
        agreements: {
          advancePaymentAccepted,
          defaultProtectionAccepted,
          nonMedicalScopeAccepted: nonMedicalAccepted,
        },
        referralHandle:
          referralStatus.state === "valid"
            ? referralStatus.handle
            : normalizeReferralHandle(referralCode) || undefined,
      });

      setSubmittedRecord(saved);
    } catch (err: any) {
      setErrorMsg(err?.message || "Something went wrong while sending your care assessment.");
    } finally {
      setLoading(false);
    }
  };

  if (submittedRecord) {
    return (
      <MainLayout>
        <div className="min-h-dvh bg-[#F7F8FA] pt-20 sm:pt-24 lg:pt-32 pb-20 px-4 sm:px-6 font-sans text-[#263044]">
          <div className="max-w-2xl mx-auto bg-white border border-[#E6EAF0] rounded-2xl p-6 sm:p-10 space-y-6 shadow-sm">
            <div className="flex items-start gap-4">
              <div className="w-12 h-12 rounded-xl bg-[#D1FAE5] border border-[#A7F3D0] text-[#065F46] flex items-center justify-center shrink-0">
                <CheckCircle2 size={26} />
              </div>
              <div className="min-w-0">
                <h1 className="text-2xl font-bold text-[#212E61] tracking-tight">
                  Client Assessment Submitted
                </h1>
                <p className="text-sm text-[#667085] mt-1 leading-relaxed">
                  Thank you,{" "}
                  <span className="font-semibold text-[#212E61]">
                    {submittedRecord.contactName}
                  </span>
                  . Your assessment for{" "}
                  <span className="font-semibold text-[#212E61]">
                    {submittedRecord.clientName}
                  </span>{" "}
                  is now live in our care team queues.
                </p>
              </div>
            </div>

            <div className="rounded-xl bg-[#EEF6F6] border border-[#A3C7CF] p-4 flex items-start gap-3">
              <ShieldCheck size={19} className="text-[#212E61] shrink-0 mt-0.5" />
              <div className="space-y-1 text-xs sm:text-sm text-[#212E61]">
                <p className="font-bold">Routing Status: Live Queue Dispatch Confirmed</p>
                <p className="font-medium leading-relaxed">
                  Routed to Super Admin, Branch Coordinator, and RN Supervisor (/admin/rm) queues.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-[#F7F8FA] border border-[#E6EAF0] rounded-xl p-5 text-sm">
              <div>
                <p className="text-xs font-semibold text-[#667085]">Reference ID</p>
                <p className="font-mono font-bold text-[#212E61] mt-0.5 tabular-nums">
                  {submittedRecord.id}
                </p>
              </div>
              <div>
                <p className="text-xs font-semibold text-[#667085]">Submitted Time (WAT)</p>
                <p className="font-semibold text-[#212E61] mt-0.5 tabular-nums">
                  {submittedRecord.submittedAtWAT}
                </p>
              </div>
              <div>
                <p className="text-xs font-semibold text-[#667085]">Assessment Status</p>
                <span className="inline-block mt-1 px-2.5 py-0.5 rounded-md bg-[#F7F0E4] text-[#86602B] border border-[#CEA663]/40 text-xs font-semibold">
                  Pending Review
                </span>
              </div>
              <div>
                <p className="text-xs font-semibold text-[#667085]">Shift Window</p>
                <p className="font-semibold text-[#212E61] mt-0.5">
                  {submittedRecord.shiftType}
                </p>
              </div>
              <div>
                <p className="text-xs font-semibold text-[#667085]">Dispatch Hub</p>
                <p className="font-semibold text-[#212E61] mt-0.5">
                  {submittedRecord.dispatchedBy}
                </p>
              </div>
              <div>
                <p className="text-xs font-semibold text-[#667085]">Home Access Protocol</p>
                <p className="font-semibold text-[#212E61] mt-0.5">
                  {submittedRecord.accessProtocol?.method || "Confirmed on File"}
                </p>
              </div>
            </div>

            <div className="bg-[#F7F8FA] border border-[#E6EAF0] rounded-xl p-4 text-xs sm:text-sm text-[#263044] font-medium leading-relaxed">
              Next step: Our nurse supervisor reviews care needs and calls you. You receive your care plan and clear bill before care starts.
            </div>

            <div className="flex flex-wrap gap-3 pt-1">
              <Link to="/plans">
                <Button variant="outline" className="rounded-xl">
                  View Care Plans
                </Button>
              </Link>
              <Link to="/">
                <Button className="rounded-xl">
                  Return Home
                </Button>
              </Link>
            </div>
          </div>
        </div>
      </MainLayout>
    );
  }

  return (
    <MainLayout>
      <SEOHead
        title="Book Non-Medical Home Care | Client Signup | VACS"
        description="Sign up for structured, supervised non-medical home care in New Owerri, Lagos, and Abuja. Compare plans and request a vetted caregiver today."
        keywords="book home caregiver Nigeria, client signup VACS, New Owerri home care booking, non-medical home care plans"
        canonicalPath="/enroll"
      />
      <div className="min-h-dvh bg-[#F7F8FA] pt-20 sm:pt-24 lg:pt-32 pb-20 px-4 sm:px-6 font-sans text-[#263044]">
        <div className="max-w-4xl mx-auto space-y-5">
          {/* Job Seeker Switch Notice */}
          <div className="bg-white border border-[#E6EAF0] rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <p className="text-xs sm:text-sm text-[#667085] font-medium">
              This form is for{" "}
              <span className="font-semibold text-[#212E61]">families booking home care</span>.
              Looking for a caregiver or nurse job?
            </p>
            <Link to="/careers" className="shrink-0">
              <Button variant="outline" size="sm" className="rounded-xl">
                Go to Careers &rarr;
              </Button>
            </Link>
          </div>

          <div className="bg-white border border-[#E6EAF0] rounded-2xl overflow-hidden shadow-sm">
            {/* Header */}
            <div className="bg-[#212E61] p-6 sm:p-8 text-white">
              <p className="text-xs font-bold uppercase tracking-wider text-[#CEA663]">
                Visiting Angels Caregivers Solutions · Client Signup
              </p>
              <h1 className="text-2xl sm:text-[28px] font-bold tracking-tight mt-1">
                Client Signup &amp; Home Care Request
              </h1>
              <p className="text-sm text-[#E6EAF0]/90 mt-1.5 max-w-2xl leading-relaxed">
                Create your family care request below. Share daily care needs, home details, and family contacts so a nurse supervisor can match your loved one with the safest care plan.
              </p>
              {referralStatus.state === "valid" && (
                <div className="mt-4 inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-[#065F46] border border-[#10B981]/50 text-xs font-semibold text-white">
                  <Gift size={15} className="text-[#CEA663] shrink-0" />
                  <span>
                    Referred by @{referralStatus.handle} · 5% Off Month 1 Invoice Active
                  </span>
                </div>
              )}
            </div>

            <form onSubmit={handleSubmit} className="p-6 sm:p-8 space-y-8">
              {errorMsg && (
                <div className="p-4 rounded-xl bg-[#FEE2E2] border border-[#FECACA] text-[#991B1B] text-sm font-medium flex items-start gap-2.5">
                  <AlertCircle size={18} className="shrink-0 mt-0.5" />
                  <span>{errorMsg}</span>
                </div>
              )}

              {/* Section 1: Care Recipient */}
              <section className="space-y-4">
                <div className="flex items-center gap-2 text-sm font-bold text-[#212E61]">
                  <User size={18} />
                  <h2>1. Care Recipient &amp; Residence Details</h2>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-[#667085] mb-1.5">
                      Client / Loved One Full Name *
                    </label>
                    <input
                      type="text"
                      value={clientName}
                      onChange={(e) => setClientName(e.target.value)}
                      placeholder="e.g., Chief Emeka Nwosu"
                      className="w-full h-11 px-3.5 bg-[#F7F8FA] border border-[#E6EAF0] rounded-xl text-sm font-medium focus:border-[#212E61] outline-none"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#667085] mb-1.5">
                      Age (or Year of Birth) *
                    </label>
                    <input
                      type="text"
                      value={clientAge}
                      onChange={(e) => setClientAge(e.target.value)}
                      placeholder="e.g., 74 years"
                      className="w-full h-11 px-3.5 bg-[#F7F8FA] border border-[#E6EAF0] rounded-xl text-sm font-medium focus:border-[#212E61] outline-none"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#667085] mb-1.5">
                      Gender
                    </label>
                    <select
                      value={clientGender}
                      onChange={(e) => setClientGender(e.target.value)}
                      className="w-full h-11 px-3.5 bg-[#F7F8FA] border border-[#E6EAF0] rounded-xl text-sm font-medium focus:border-[#212E61] outline-none"
                    >
                      <option value="Female">Female</option>
                      <option value="Male">Male</option>
                      <option value="Prefer not to say">Prefer not to say</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#667085] mb-1.5">
                      Nearest VACS Dispatch Hub *
                    </label>
                    <select
                      value={branchId}
                      onChange={(e) => setBranchId(e.target.value)}
                      className="w-full h-11 px-3.5 bg-[#F7F8FA] border border-[#E6EAF0] rounded-xl text-sm font-medium focus:border-[#212E61] outline-none"
                    >
                      {dispatchBranches.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="sm:col-span-2">
                    <NigeriaLocationSelector
                      value={stateLga}
                      onChange={setStateLga}
                      onHubSuggest={setBranchId}
                      label="Region, State & Area (LGA)"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-[#667085] mb-1.5">
                      Home Residential Address *
                    </label>
                    <div className="relative">
                      <Home size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#667085]" />
                      <input
                        type="text"
                        value={address}
                        onChange={(e) => setAddress(e.target.value)}
                        placeholder="House number, street, estate, city"
                        className="w-full h-11 pl-10 pr-3.5 bg-[#F7F8FA] border border-[#E6EAF0] rounded-xl text-sm font-medium focus:border-[#212E61] outline-none"
                        required
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#667085] mb-1.5">
                      Nearest Landmark / Gate Directions *
                    </label>
                    <input
                      type="text"
                      value={landmark}
                      onChange={(e) => setLandmark(e.target.value)}
                      placeholder="e.g., Opposite St. Jude junction, white gate"
                      className="w-full h-11 px-3.5 bg-[#F7F8FA] border border-[#E6EAF0] rounded-xl text-sm font-medium focus:border-[#212E61] outline-none"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#667085] mb-1.5">
                      Expected Care Start Date
                    </label>
                    <input
                      type="date"
                      value={moveInDate}
                      onChange={(e) => setMoveInDate(e.target.value)}
                      className="w-full h-11 px-3.5 bg-[#F7F8FA] border border-[#E6EAF0] rounded-xl text-sm font-medium focus:border-[#212E61] outline-none"
                    />
                  </div>
                </div>
              </section>

              {/* Section 2: Primary & Secondary Contacts */}
              <section className="space-y-4 border-t border-[#E6EAF0] pt-6">
                <div className="flex items-center gap-2 text-sm font-bold text-[#212E61]">
                  <Phone size={18} />
                  <h2>2. Primary &amp; Secondary Family Next-of-Kin</h2>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-[#667085] mb-1.5">
                      Primary Contact Full Name *
                    </label>
                    <input
                      type="text"
                      value={contactName}
                      onChange={(e) => setContactName(e.target.value)}
                      placeholder="e.g., Adaora Nwosu"
                      className="w-full h-11 px-3.5 bg-[#F7F8FA] border border-[#E6EAF0] rounded-xl text-sm font-medium focus:border-[#212E61] outline-none"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#667085] mb-1.5">
                      Relationship *
                    </label>
                    <select
                      value={contactRelationship}
                      onChange={(e) => setContactRelationship(e.target.value)}
                      className="w-full h-11 px-3.5 bg-[#F7F8FA] border border-[#E6EAF0] rounded-xl text-sm font-medium focus:border-[#212E61] outline-none"
                    >
                      {RELATIONSHIPS.map((rel) => (
                        <option key={rel} value={rel}>
                          {rel}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#667085] mb-1.5">
                      Primary Phone Number *
                    </label>
                    <input
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="e.g., +234 803 123 4567"
                      className="w-full h-11 px-3.5 bg-[#F7F8FA] border border-[#E6EAF0] rounded-xl text-sm font-medium focus:border-[#212E61] outline-none tabular-nums"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#667085] mb-1.5">
                      WhatsApp or Email (Optional)
                    </label>
                    <input
                      type="text"
                      value={whatsappOrEmail}
                      onChange={(e) => setWhatsappOrEmail(e.target.value)}
                      placeholder="family@example.com or +234..."
                      className="w-full h-11 px-3.5 bg-[#F7F8FA] border border-[#E6EAF0] rounded-xl text-sm font-medium focus:border-[#212E61] outline-none"
                    />
                  </div>
                </div>

                {/* Secondary NOK */}
                <div className="p-4 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] space-y-3">
                  <p className="text-xs font-bold text-[#212E61]">
                    Secondary Next-of-Kin{" "}
                    {needsLiveInPrep
                      ? "(Required for On-Call Standby or Live-In Care)"
                      : "(Recommended)"}
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <input
                      type="text"
                      value={secondaryName}
                      onChange={(e) => setSecondaryName(e.target.value)}
                      placeholder="Secondary NOK Full Name"
                      className="h-10 px-3 bg-white border border-[#E6EAF0] rounded-xl text-sm font-medium focus:border-[#212E61] outline-none"
                    />
                    <select
                      value={secondaryRelationship}
                      onChange={(e) => setSecondaryRelationship(e.target.value)}
                      className="h-10 px-3 bg-white border border-[#E6EAF0] rounded-xl text-sm font-medium focus:border-[#212E61] outline-none"
                    >
                      {RELATIONSHIPS.map((rel) => (
                        <option key={rel} value={rel}>
                          {rel}
                        </option>
                      ))}
                    </select>
                    <input
                      type="tel"
                      value={secondaryPhone}
                      onChange={(e) => setSecondaryPhone(e.target.value)}
                      placeholder="+234 806 000 0000"
                      className="h-10 px-3 bg-white border border-[#E6EAF0] rounded-xl text-sm font-medium focus:border-[#212E61] outline-none tabular-nums"
                    />
                  </div>
                </div>

                {/* Referral Code / Username (Optional) */}
                <div className="p-4 rounded-xl bg-[#FAFBFD] border border-[#E6EAF0] space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label
                      htmlFor="client-referral-code"
                      className="text-xs font-bold text-[#212E61] flex items-center gap-1.5"
                    >
                      <Gift size={14} className="text-[#86602B]" />
                      <span>Referral Code / Username (Optional)</span>
                    </label>
                    {referralStatus.state === "valid" && (
                      <span className="text-xs font-bold text-[#065F46]">
                        5% Off Month 1 Invoice Ready
                      </span>
                    )}
                  </div>
                  <input
                    id="client-referral-code"
                    type="text"
                    value={referralCode}
                    onChange={(e) => setReferralCode(e.target.value)}
                    placeholder="e.g. adaeze or vacs-cg-4821"
                    className="w-full h-11 px-3.5 bg-white border border-[#E6EAF0] rounded-xl text-sm font-medium focus:border-[#212E61] outline-none"
                  />
                  {referralStatus.state === "checking" && (
                    <p className="text-xs text-[#667085]">Checking referral username...</p>
                  )}
                  {referralStatus.state === "valid" && (
                    <p className="text-xs font-semibold text-[#065F46]">
                      {referralStatus.message}
                    </p>
                  )}
                  {referralStatus.state === "invalid" && (
                    <p className="text-xs font-semibold text-[#B45309]">
                      {referralStatus.message}
                    </p>
                  )}
                </div>
              </section>

              {/* Section 3: Guided Care Assessment */}
              <section className="space-y-5 border-t border-[#E6EAF0] pt-6">
                <div className="flex items-center gap-2 text-sm font-bold text-[#212E61]">
                  <CalendarClock size={18} />
                  <h2>3. Guided Care Assessment &amp; Daily Support Needs</h2>
                </div>

                {/* Living Situation */}
                <div className="space-y-2.5">
                  <label className="block text-xs font-semibold text-[#667085]">
                    What best describes your loved one&apos;s living situation? *
                  </label>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    {LIVING_SITUATION_OPTIONS.map((opt) => {
                      const active = livingSituation === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setLivingSituation(opt.id)}
                          className={`p-3.5 rounded-xl border text-left transition-colors cursor-pointer ${
                            active
                              ? "bg-[#212E61] text-white border-[#212E61]"
                              : "bg-[#F7F8FA] text-[#263044] border-[#E6EAF0] hover:border-[#212E61]/40"
                          }`}
                        >
                          <p className="text-xs sm:text-sm font-bold leading-snug">{opt.label}</p>
                          <p
                            className={`text-xs mt-1 leading-relaxed ${
                              active ? "text-[#E6EAF0]/90" : "text-[#667085]"
                            }`}
                          >
                            {opt.detail}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-[#667085] mb-1.5">
                      Mobility &amp; Standing Level *
                    </label>
                    <select
                      value={mobilityLevel}
                      onChange={(e) => setMobilityLevel(e.target.value)}
                      className="w-full h-11 px-3.5 bg-[#F7F8FA] border border-[#E6EAF0] rounded-xl text-sm font-medium focus:border-[#212E61] outline-none"
                    >
                      {MOBILITY_LEVEL_OPTIONS.map((opt) => (
                        <option key={opt.id} value={opt.id}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#667085] mb-1.5">
                      Urgent Home Support &amp; Respite Frequency *
                    </label>
                    <select
                      value={flareUpFrequency}
                      onChange={(e) => setFlareUpFrequency(e.target.value)}
                      className="w-full h-11 px-3.5 bg-[#F7F8FA] border border-[#E6EAF0] rounded-xl text-sm font-medium focus:border-[#212E61] outline-none"
                    >
                      {FLARE_UP_OPTIONS.map((opt) => (
                        <option key={opt.id} value={opt.id}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-[#667085] mb-1.5">
                      Preferred Care Schedule (WAT) *
                    </label>
                    <select
                      value={scheduleChoice}
                      onChange={(e) => setScheduleChoice(e.target.value)}
                      className="w-full h-11 px-3.5 bg-[#F7F8FA] border border-[#E6EAF0] rounded-xl text-sm font-medium focus:border-[#212E61] outline-none"
                    >
                      {SCHEDULE_OPTIONS.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                  </div>

                  {scheduleChoice === SCHEDULE_OPTIONS[5] && (
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-semibold text-[#667085] mb-1.5">
                        Specify Custom Hours (12-Hour AM/PM WAT) *
                      </label>
                      <input
                        type="text"
                        value={customSchedule}
                        onChange={(e) => setCustomSchedule(e.target.value)}
                        placeholder="e.g., 9:00 AM to 5:00 PM WAT (Monday to Saturday)"
                        className="w-full h-11 px-3.5 bg-[#F7F8FA] border border-[#E6EAF0] rounded-xl text-sm font-medium focus:border-[#212E61] outline-none"
                      />
                    </div>
                  )}
                </div>

                {needsLiveInPrep && (
                  <div className="p-4 rounded-xl bg-[#EEF6F6] border border-[#A3C7CF] space-y-3">
                    <p className="text-xs font-bold text-[#212E61]">
                      Home Readiness for Live-In or On-Call Overnight Care
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <button
                        type="button"
                        onClick={() => setSubsistenceOption("HOUSEHOLD_MEALS")}
                        className={`p-3 rounded-xl border text-left cursor-pointer ${
                          subsistenceOption === "HOUSEHOLD_MEALS"
                            ? "bg-[#212E61] text-white border-[#212E61]"
                            : "bg-white text-[#263044] border-[#E6EAF0]"
                        }`}
                      >
                        <p className="text-sm font-bold">Household Provides 3 Daily Meals</p>
                        <p
                          className={`text-xs mt-0.5 ${
                            subsistenceOption === "HOUSEHOLD_MEALS"
                              ? "text-[#E6EAF0]/90"
                              : "text-[#667085]"
                          }`}
                        >
                          No daily meal allowance added
                        </p>
                      </button>
                      <button
                        type="button"
                        onClick={() => setSubsistenceOption("FEEDING_ALLOWANCE")}
                        className={`p-3 rounded-xl border text-left cursor-pointer ${
                          subsistenceOption === "FEEDING_ALLOWANCE"
                            ? "bg-[#212E61] text-white border-[#212E61]"
                            : "bg-white text-[#263044] border-[#E6EAF0]"
                        }`}
                      >
                        <p className="text-sm font-bold">Include ₦2,500/Day Meal Allowance</p>
                        <p
                          className={`text-xs mt-0.5 ${
                            subsistenceOption === "FEEDING_ALLOWANCE"
                              ? "text-[#E6EAF0]/90"
                              : "text-[#667085]"
                          }`}
                        >
                          Provided directly for caregiver daily meals
                        </p>
                      </button>
                    </div>
                    <label className="flex items-start gap-2.5 text-xs sm:text-sm text-[#263044] cursor-pointer pt-1">
                      <input
                        type="checkbox"
                        checked={privateRestingSpaceConfirmed}
                        onChange={(e) => setPrivateRestingSpaceConfirmed(e.target.checked)}
                        className="mt-0.5 w-4 h-4 accent-[#212E61]"
                      />
                      <span>
                        A safe, private rest space is ready for overnight care. Caregivers rotate every 7 days.
                      </span>
                    </label>
                  </div>
                )}

                {/* Reassuring RN Assessment Notice */}
                <div className="p-4 rounded-xl bg-[#212E61] text-white flex items-start gap-3">
                  <ShieldCheck size={20} className="text-[#CEA663] shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <p className="text-xs font-bold text-[#CEA663] uppercase tracking-wider">
                      Quality-Guided Non-Medical Plan
                    </p>
                    <p className="text-xs sm:text-sm text-[#E6EAF0] leading-relaxed">
                      An RN Supervisor reviews every non-medical care plan for quality and safety first. You will receive your daily support schedule and clear Naira bill before care begins.
                    </p>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#667085] mb-2">
                    Select Needed Daily Care Activities *
                  </label>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    {CORE_ACTIVITIES.map((act) => {
                      const active = requestedActivities.includes(act.key);
                      return (
                        <button
                          key={act.key}
                          type="button"
                          onClick={() => toggleActivity(act.key)}
                          className={`min-h-[48px] px-3 py-2.5 rounded-xl border text-left flex items-center gap-2 transition-colors cursor-pointer ${
                            active
                              ? "bg-[#212E61] text-white border-[#212E61]"
                              : "bg-[#F7F8FA] text-[#263044] border-[#E6EAF0] hover:border-[#212E61]"
                          }`}
                        >
                          <span aria-hidden="true" className="text-base shrink-0">
                            {act.icon}
                          </span>
                          <span className="text-xs font-semibold leading-tight break-words">
                            {act.label}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#667085] mb-1.5">
                    Mobility, Home Setup &amp; Dietary Notes
                  </label>
                  <textarea
                    rows={3}
                    value={homeNotes}
                    onChange={(e) => setHomeNotes(e.target.value)}
                    placeholder="Share helpful home details (e.g., occasional sudden help needs, walker use, meals to reheat, or best time for an RN quality check-in call)."
                    className="w-full p-3.5 bg-[#F7F8FA] border border-[#E6EAF0] rounded-xl text-sm font-medium focus:border-[#212E61] outline-none"
                  />
                </div>
              </section>

              {/* Section 4: Key & Home Access + External Escalation Contacts */}
              <section className="space-y-4 border-t border-[#E6EAF0] pt-6">
                <div className="flex items-center gap-2 text-sm font-bold text-[#212E61]">
                  <KeyRound size={18} />
                  <h2>4. Home Access &amp; Emergency Healthcare Contacts</h2>
                </div>
                <p className="text-xs text-[#667085]">
                  Shared only with your care team for safe entry and external hospital referral if an emergency occurs.
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-[#667085] mb-1.5">
                      Agreed Home Entry Protocol
                    </label>
                    <select
                      value={accessMethod}
                      onChange={(e) => setAccessMethod(e.target.value)}
                      className="w-full h-11 px-3.5 bg-[#F7F8FA] border border-[#E6EAF0] rounded-xl text-sm font-medium focus:border-[#212E61] outline-none"
                    >
                      {ACCESS_METHODS.map((m) => (
                        <option key={m} value={m}>
                          {m}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#667085] mb-1.5">
                      Backup Key Holder / Gate Contact
                    </label>
                    <input
                      type="text"
                      value={backupKeyHolder}
                      onChange={(e) => setBackupKeyHolder(e.target.value)}
                      placeholder="e.g., Estate Security / Auntie Chioma (+234...)"
                      className="w-full h-11 px-3.5 bg-[#F7F8FA] border border-[#E6EAF0] rounded-xl text-sm font-medium focus:border-[#212E61] outline-none"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-[#667085] mb-1.5">
                      Gate or Entry Notes (Do not type private PIN codes here)
                    </label>
                    <input
                      type="text"
                      value={accessNotes}
                      onChange={(e) => setAccessNotes(e.target.value)}
                      placeholder="e.g., Call family contact before gate entry; spare key on porch"
                      className="w-full h-11 px-3.5 bg-[#F7F8FA] border border-[#E6EAF0] rounded-xl text-sm font-medium focus:border-[#212E61] outline-none"
                    />
                  </div>
                </div>

                <div className="p-4 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] space-y-3">
                  <div className="flex items-center gap-2 text-xs font-bold text-[#212E61]">
                    <Stethoscope size={15} className="text-[#212E61]" />
                    <span>External Escalation Directory (Personal Nurse, Dietician &amp; Preferred Hospital)</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <input
                      type="text"
                      value={personalNurseName}
                      onChange={(e) => setPersonalNurseName(e.target.value)}
                      placeholder="Personal Nurse Name (Optional)"
                      className="h-10 px-3 bg-white border border-[#E6EAF0] rounded-xl text-sm font-medium focus:border-[#212E61] outline-none"
                    />
                    <input
                      type="tel"
                      value={personalNursePhone}
                      onChange={(e) => setPersonalNursePhone(e.target.value)}
                      placeholder="Personal Nurse Phone"
                      className="h-10 px-3 bg-white border border-[#E6EAF0] rounded-xl text-sm font-medium focus:border-[#212E61] outline-none tabular-nums"
                    />
                    <input
                      type="text"
                      value={dieticianName}
                      onChange={(e) => setDieticianName(e.target.value)}
                      placeholder="Dietician Name / Meal Plan Reference (Optional)"
                      className="h-10 px-3 bg-white border border-[#E6EAF0] rounded-xl text-sm font-medium focus:border-[#212E61] outline-none"
                    />
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <input
                        type="text"
                        value={preferredHospital}
                        onChange={(e) => setPreferredHospital(e.target.value)}
                        placeholder="Preferred Hospital"
                        className="h-10 px-3 bg-white border border-[#E6EAF0] rounded-xl text-sm font-medium focus:border-[#212E61] outline-none"
                      />
                      <input
                        type="tel"
                        value={hospitalPhone}
                        onChange={(e) => setHospitalPhone(e.target.value)}
                        placeholder="Hospital Phone"
                        className="h-10 px-3 bg-white border border-[#E6EAF0] rounded-xl text-sm font-medium focus:border-[#212E61] outline-none tabular-nums"
                      />
                    </div>
                  </div>
                </div>
              </section>

              {/* Section 5: Terms & Agreements */}
              <section className="space-y-3 border-t border-[#E6EAF0] pt-6">
                <div className="p-4 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] flex items-start gap-3">
                  <ShieldCheck size={20} className="text-[#212E61] shrink-0 mt-0.5" />
                  <p className="text-xs text-[#667085] leading-relaxed">
                    <strong className="text-[#212E61]">Non-Medical Care Notice:</strong> VACS provides non-medical home care and daily living support (bathing, meals, mobility, errands, and companionship) with RN quality oversight. VACS is not a hospital, clinic, or medical facility and does not offer medical diagnosis, treatment, or emergency clinical care. Urgent medical needs go straight to your Personal Nurse or Preferred Hospital.
                  </p>
                </div>

                <label className="flex items-start gap-3 p-3.5 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] cursor-pointer text-xs sm:text-sm text-[#263044]">
                  <input
                    type="checkbox"
                    checked={nonMedicalAccepted}
                    onChange={(e) => setNonMedicalAccepted(e.target.checked)}
                    className="mt-0.5 w-4 h-4 accent-[#212E61]"
                  />
                  <span>
                    I confirm these details are true. I understand VACS provides non-medical home care and does not replace a hospital, clinic, or medical doctor.
                  </span>
                </label>

                <label className="flex items-start gap-3 p-3.5 rounded-xl bg-[#F7F0E4]/60 border border-[#CEA663]/40 cursor-pointer text-xs sm:text-sm text-[#263044]">
                  <input
                    type="checkbox"
                    checked={advancePaymentAccepted}
                    onChange={(e) => setAdvancePaymentAccepted(e.target.checked)}
                    className="mt-0.5 w-4 h-4 accent-[#212E61]"
                  />
                  <span>
                    I agree to <strong className="font-semibold">pay in advance</strong> before caregiver dispatch or standby starts.
                  </span>
                </label>

                <label className="flex items-start gap-3 p-3.5 rounded-xl bg-[#F7F0E4]/60 border border-[#CEA663]/40 cursor-pointer text-xs sm:text-sm text-[#263044]">
                  <input
                    type="checkbox"
                    checked={defaultProtectionAccepted}
                    onChange={(e) => setDefaultProtectionAccepted(e.target.checked)}
                    className="mt-0.5 w-4 h-4 accent-[#212E61]"
                  />
                  <span>
                    I accept VACS billing rules: overdue bills pause care after 12 hours with a 5% monthly late fee.
                  </span>
                </label>
              </section>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#E6EAF0]">
                <Link
                  to="/plans"
                  className="text-xs font-semibold text-[#667085] hover:text-[#212E61]"
                >
                  &larr; Compare Care Plans
                </Link>
                <Button
                  type="submit"
                  disabled={loading}
                  size="lg"
                  className="rounded-xl gap-2"
                >
                  <ClipboardCheck size={17} />
                  {loading ? "Submitting Signup..." : "Complete Client Signup"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      </div>
    </MainLayout>
  );
}
