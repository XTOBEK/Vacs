import React, { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import MainLayout from "../../components/layout/MainLayout";
import { Button } from "../../components/ui/Button";
import { db } from "../../lib/firebase";
import { doc, onSnapshot, setDoc } from "firebase/firestore";
import {
  CAREGIVER_RANKS,
  CaregiverRankCode,
  DEFAULT_RATE_CARD,
  NIGERIAN_STATES_LGA,
  RateCardConfig,
  SERVICE_TIERS,
  ServiceTierId,
  SubsistenceOption,
  Tier5BlockOption,
  calcCareQuote,
  formatNaira,
  isRankEligibleForTier5Surge,
} from "../../lib/vacsTypes";
import { CORE_ACTIVITIES } from "../../components/care/ActivityTracker";
import {
  AlertCircle,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  Home,
  KeyRound,
  Phone,
  ShieldCheck,
  Stethoscope,
  User,
} from "lucide-react";

const DISPATCH_BRANCHES = [
  { id: "owerri", label: "VACS Central Dispatch — Owerri" },
  { id: "lagos", label: "VACS Lagos Hub — Victoria Island" },
  { id: "abuja", label: "VACS Abuja Hub — Wuse II" },
  { id: "portharcourt", label: "VACS Port Harcourt Hub" },
];

const SCHEDULE_OPTIONS = [
  "Morning Care · 08:00 AM – 04:00 PM WAT",
  "Afternoon Support · 12:00 PM – 08:00 PM WAT",
  "Night Care · 08:00 PM – 06:00 AM WAT",
  "24-Hour Live-In Care · Full Daily Rotation",
  "Episodic Call-In Standby (2–4 Hr Emergency Dispatch)",
  "Custom Hours (Specify in AM/PM WAT)",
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

export default function RegistrationPage() {
  const [searchParams] = useSearchParams();
  const [rateCard, setRateCard] = useState<RateCardConfig>(DEFAULT_RATE_CARD);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [submittedRecord, setSubmittedRecord] = useState<any | null>(null);

  const initialTier = (searchParams.get("tier") || "TIER_2").toUpperCase() as ServiceTierId;
  const validTier: ServiceTierId = SERVICE_TIERS.some((t) => t.id === initialTier)
    ? initialTier
    : "TIER_2";
  const initialRankRaw = (searchParams.get("rank") || "HCA_II").toUpperCase() as CaregiverRankCode;
  const initialRank: CaregiverRankCode = CAREGIVER_RANKS.some((r) => r.code === initialRankRaw)
    ? validTier === "TIER_5" && !isRankEligibleForTier5Surge(initialRankRaw)
      ? "HCA_II"
      : initialRankRaw
    : validTier === "TIER_5"
      ? "HCA_II"
      : "HCA_I";

  // Section 1: Care Recipient Details
  const [clientName, setClientName] = useState("");
  const [clientAge, setClientAge] = useState("");
  const [clientGender, setClientGender] = useState("Female");
  const [stateLga, setStateLga] = useState(NIGERIAN_STATES_LGA[0]);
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

  // Section 3: Care Tier, Rank, Subsistence & Schedule
  const [serviceTier, setServiceTier] = useState<ServiceTierId>(validTier);
  const [preferredRank, setPreferredRank] = useState<CaregiverRankCode>(initialRank);
  const [tier5Block, setTier5Block] = useState<Tier5BlockOption>(
    (searchParams.get("block") as Tier5BlockOption) || "STANDBY_ONLY"
  );
  const [subsistenceOption, setSubsistenceOption] = useState<SubsistenceOption>(
    (searchParams.get("subsistence") as SubsistenceOption) || "HOUSEHOLD_MEALS"
  );
  const [privateRestingSpaceConfirmed, setPrivateRestingSpaceConfirmed] = useState(false);
  const [scheduleChoice, setScheduleChoice] = useState(
    validTier === "TIER_5"
      ? SCHEDULE_OPTIONS[4]
      : validTier === "TIER_4"
        ? SCHEDULE_OPTIONS[3]
        : SCHEDULE_OPTIONS[0]
  );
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

  useEffect(() => {
    fetch("/api/rate-card")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.rateCard?.tiers) setRateCard((prev) => ({ ...prev, ...data.rateCard }));
      })
      .catch(() => {});
    const unsub = onSnapshot(
      doc(db, "cms", "rate_card"),
      (snap) => {
        if (snap.exists()) {
          const data = snap.data() as Partial<RateCardConfig>;
          if (data?.tiers) setRateCard((prev) => ({ ...prev, ...data } as RateCardConfig));
        }
      },
      () => {}
    );
    return unsub;
  }, []);

  const branchMeta =
    DISPATCH_BRANCHES.find((b) => b.id === branchId) || DISPATCH_BRANCHES[0];

  const handleTierChange = (nextTier: ServiceTierId) => {
    setServiceTier(nextTier);
    if (nextTier === "TIER_5") {
      if (!isRankEligibleForTier5Surge(preferredRank)) {
        setPreferredRank("HCA_II");
      }
      setScheduleChoice(SCHEDULE_OPTIONS[4]);
    } else if (nextTier === "TIER_4") {
      setScheduleChoice(SCHEDULE_OPTIONS[3]);
    } else if (scheduleChoice === SCHEDULE_OPTIONS[4]) {
      setScheduleChoice(SCHEDULE_OPTIONS[0]);
    }
  };

  const liveQuote = useMemo(
    () =>
      calcCareQuote({
        tierId: serviceTier,
        rankCode: preferredRank,
        tier5Block,
        subsistenceOption,
        rateCard,
      }),
    [serviceTier, preferredRank, tier5Block, subsistenceOption, rateCard]
  );

  const toggleActivity = (key: string) => {
    setRequestedActivities((prev) =>
      prev.includes(key) ? prev.filter((item) => item !== key) : [...prev, key]
    );
  };

  const resolvedSchedule =
    scheduleChoice === SCHEDULE_OPTIONS[5]
      ? customSchedule.trim() || "Custom Hours (AM/PM WAT)"
      : scheduleChoice;

  const needsLiveInPrep = serviceTier === "TIER_4" || serviceTier === "TIER_5";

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
    if (serviceTier === "TIER_5" && !isRankEligibleForTier5Surge(preferredRank)) {
      return setErrorMsg(
        "Tier 5 Live-In Surge requires an HCA II, SCA I, or SCA II caregiver."
      );
    }
    if (needsLiveInPrep && !privateRestingSpaceConfirmed) {
      return setErrorMsg(
        "Please confirm that a private, safe resting space is available for a live-in caregiver."
      );
    }
    if (needsLiveInPrep && (!secondaryName.trim() || !secondaryPhone.trim())) {
      return setErrorMsg(
        "Live-in and Tier 5 Standby care require a Secondary Next-of-Kin name and phone number."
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
        "Please review and accept all three care, advance payment, and default-protection terms."
      );
    }

    setLoading(true);
    const id = `CL-APP-${Date.now()}`;
    const nowIso = new Date().toISOString();

    const payload = {
      id,
      clientName: clientName.trim(),
      clientAge: clientAge.trim(),
      clientGender,
      address: address.trim(),
      landmark: landmark.trim(),
      stateLga,
      branchId: branchMeta.id,
      dispatchedBy: branchMeta.label,
      contactName: contactName.trim(),
      contactRelationship,
      phone: phone.trim(),
      whatsappOrEmail: whatsappOrEmail.trim(),
      secondaryContact: {
        name: secondaryName.trim(),
        relationship: secondaryRelationship,
        phone: secondaryPhone.trim(),
      },
      serviceTier,
      preferredRank: liveQuote.rankCode,
      episodeBlock: serviceTier === "TIER_5" ? tier5Block : "STANDBY_ONLY",
      subsistenceOption,
      moveInDate: moveInDate.trim(),
      startDate: moveInDate.trim(),
      estimatedQuoteNgn: liveQuote.totalClientNgn,
      rotationCycleDays: 7,
      privateRestingSpaceConfirmed,
      accessProtocol: {
        method: accessMethod,
        backupHolder: backupKeyHolder.trim(),
        notes: accessNotes.trim(),
      },
      externalContacts: {
        personalNurseName: personalNurseName.trim(),
        personalNursePhone: personalNursePhone.trim(),
        dieticianName: dieticianName.trim(),
        preferredHospital: preferredHospital.trim(),
        hospitalPhone: hospitalPhone.trim(),
      },
      agreements: {
        advancePaymentAccepted,
        defaultProtectionAccepted,
        nonMedicalScopeAccepted: nonMedicalAccepted,
      },
      preferredSchedule: resolvedSchedule,
      requestedActivities,
      homeNotes: homeNotes.trim(),
      status: "PENDING_REVIEW",
      assessmentStatus: "PENDING_CARE_ASSESSMENT",
      preActivationStatus: "PENDING_PRE_ACTIVATION",
      advancePaymentStatus: "UNPAID",
      createdAt: nowIso,
    };

    try {
      let firestoreSaved = false;
      try {
        await setDoc(doc(db, "client_enrollments", id), payload);
        firestoreSaved = true;
      } catch (fsErr) {
        console.warn("Client enrollment Firestore save warning:", fsErr);
      }

      const apiRes = await fetch("/api/client-enrollments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (!apiRes.ok && !firestoreSaved) {
        const errData = await apiRes.json().catch(() => ({}));
        throw new Error(
          errData?.error || "We could not send your care request right now. Please try again."
        );
      }

      setSubmittedRecord(payload);
    } catch (err: any) {
      setErrorMsg(err?.message || "Something went wrong while sending your care request.");
    } finally {
      setLoading(false);
    }
  };

  if (submittedRecord) {
    return (
      <MainLayout>
        <div className="min-h-screen bg-[#F8FAFC] pt-28 pb-20 px-4 sm:px-6 font-sans">
          <div className="max-w-2xl mx-auto bg-white border border-[#E2E8F0] rounded-2xl p-6 sm:p-10 space-y-6 shadow-sm">
            <div className="flex items-start gap-4">
              <div className="w-12 h-12 rounded-xl bg-[#D1FAE5] border border-[#A7F3D0] text-[#065F46] flex items-center justify-center shrink-0">
                <CheckCircle2 size={26} />
              </div>
              <div className="min-w-0">
                <h1 className="text-2xl font-bold text-[#1E293B] tracking-tight">
                  Care Enrollment &amp; Pre-Activation File Received
                </h1>
                <p className="text-sm text-[#475569] mt-1">
                  Thank you, <span className="font-semibold text-[#1E293B]">{submittedRecord.contactName}</span>. Your care request for{" "}
                  <span className="font-semibold text-[#1E293B]">{submittedRecord.clientName}</span> is now waiting for RN Care Assessment and Super Admin pre-activation.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl p-5 text-sm">
              <div>
                <p className="text-xs font-semibold text-[#475569]">Reference Number</p>
                <p className="font-mono font-bold text-[#1E293B] mt-0.5 tabular-nums">
                  {submittedRecord.id}
                </p>
              </div>
              <div>
                <p className="text-xs font-semibold text-[#475569]">Pre-Activation Stage</p>
                <span className="inline-block mt-1 px-2.5 py-0.5 rounded-md bg-[#FEF3C7] text-[#92400E] border border-[#FDE68A] text-xs font-semibold">
                  PENDING_PRE_ACTIVATION
                </span>
              </div>
              <div>
                <p className="text-xs font-semibold text-[#475569]">Selected Care Tier &amp; Rank</p>
                <p className="font-semibold text-[#1E293B] mt-0.5">
                  {submittedRecord.serviceTier.replace("_", " ")} ·{" "}
                  {submittedRecord.preferredRank.replace("_", " ")}
                </p>
              </div>
              <div>
                <p className="text-xs font-semibold text-[#475569]">Estimated Advance Quote</p>
                <p className="font-bold text-[#0F4C5C] mt-0.5 tabular-nums">
                  {formatNaira(submittedRecord.estimatedQuoteNgn)}
                </p>
              </div>
              <div>
                <p className="text-xs font-semibold text-[#475569]">Dispatch Hub</p>
                <p className="font-semibold text-[#1E293B] mt-0.5">
                  {submittedRecord.dispatchedBy}
                </p>
              </div>
              <div>
                <p className="text-xs font-semibold text-[#475569]">Key &amp; Access Protocol</p>
                <p className="font-semibold text-[#1E293B] mt-0.5">
                  {submittedRecord.accessProtocol?.method || "Confirmed on File"}
                </p>
              </div>
            </div>

            <div className="bg-[#E0F2FE]/50 border border-[#BAE6FD] rounded-xl p-4 text-xs sm:text-sm text-[#0F4C5C] font-medium leading-relaxed">
              Next Step: Our Registered Nurse Supervisor will verify escalation contacts and home readiness, and Super Admin will verify your advance payment to unlock Standby or Active Dispatch.
            </div>

            <div className="flex flex-wrap gap-3 pt-1">
              <Link to="/plans">
                <Button variant="outline" className="h-11 px-5 rounded-xl text-sm font-semibold">
                  View Care Plans
                </Button>
              </Link>
              <Link to="/">
                <Button className="h-11 px-5 rounded-xl bg-[#0F4C5C] hover:bg-[#0B3945] text-white text-sm font-semibold">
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
      <div className="min-h-screen bg-[#F8FAFC] pt-28 pb-20 px-4 sm:px-6 font-sans text-[#1E293B]">
        <div className="max-w-4xl mx-auto space-y-5">
          {/* Job Seeker Switch Notice */}
          <div className="bg-white border border-[#E2E8F0] rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <p className="text-xs sm:text-sm text-[#475569] font-medium">
              This form is for <span className="font-semibold text-[#1E293B]">families &amp; clients</span> arranging non-medical home care. Looking to work as a caregiver or RN?
            </p>
            <Link to="/careers" className="shrink-0">
              <Button variant="outline" className="h-10 px-4 rounded-xl text-xs font-semibold">
                Go to Careers &rarr;
              </Button>
            </Link>
          </div>

          <div className="bg-white border border-[#E2E8F0] rounded-2xl overflow-hidden shadow-sm">
            {/* Header */}
            <div className="bg-[#0F4C5C] p-6 sm:p-8 text-white">
              <p className="text-xs font-semibold uppercase tracking-wider text-teal-100">
                Visiting Angels Caregivers Solutions · Nigeria Client Intake
              </p>
              <h1 className="text-2xl sm:text-[28px] font-bold tracking-tight mt-1">
                Enroll for Home Care &amp; Standby Readiness
              </h1>
              <p className="text-sm text-teal-100 mt-1.5 max-w-2xl">
                Complete this form to select your Service Tier (1–5), preferred caregiver rank, key access rules, and emergency escalation contacts.
              </p>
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
                <div className="flex items-center gap-2 text-sm font-bold text-[#0F4C5C]">
                  <User size={18} />
                  <h2>1. Care Recipient &amp; Residence Details</h2>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-[#475569] mb-1.5">
                      Client / Loved One Full Name *
                    </label>
                    <input
                      type="text"
                      value={clientName}
                      onChange={(e) => setClientName(e.target.value)}
                      placeholder="e.g., Chief Emeka Nwosu"
                      className="w-full h-11 px-3.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl text-sm font-medium focus:border-[#0F4C5C] outline-none"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#475569] mb-1.5">
                      Age (or Year of Birth) *
                    </label>
                    <input
                      type="text"
                      value={clientAge}
                      onChange={(e) => setClientAge(e.target.value)}
                      placeholder="e.g., 74 years"
                      className="w-full h-11 px-3.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl text-sm font-medium focus:border-[#0F4C5C] outline-none"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#475569] mb-1.5">
                      Gender
                    </label>
                    <select
                      value={clientGender}
                      onChange={(e) => setClientGender(e.target.value)}
                      className="w-full h-11 px-3.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl text-sm font-medium focus:border-[#0F4C5C] outline-none"
                    >
                      <option value="Female">Female</option>
                      <option value="Male">Male</option>
                      <option value="Prefer not to say">Prefer not to say</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#475569] mb-1.5">
                      Nearest VACS Dispatch Hub *
                    </label>
                    <select
                      value={branchId}
                      onChange={(e) => setBranchId(e.target.value)}
                      className="w-full h-11 px-3.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl text-sm font-medium focus:border-[#0F4C5C] outline-none"
                    >
                      {DISPATCH_BRANCHES.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#475569] mb-1.5">
                      State &amp; LGA *
                    </label>
                    <select
                      value={stateLga}
                      onChange={(e) => setStateLga(e.target.value)}
                      className="w-full h-11 px-3.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl text-sm font-medium focus:border-[#0F4C5C] outline-none"
                    >
                      {NIGERIAN_STATES_LGA.map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-[#475569] mb-1.5">
                      Home Residential Address *
                    </label>
                    <div className="relative">
                      <Home size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#475569]" />
                      <input
                        type="text"
                        value={address}
                        onChange={(e) => setAddress(e.target.value)}
                        placeholder="House number, street, estate, city"
                        className="w-full h-11 pl-10 pr-3.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl text-sm font-medium focus:border-[#0F4C5C] outline-none"
                        required
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#475569] mb-1.5">
                      Nearest Landmark / Gate Directions *
                    </label>
                    <input
                      type="text"
                      value={landmark}
                      onChange={(e) => setLandmark(e.target.value)}
                      placeholder="e.g., Opposite St. Jude junction, white gate"
                      className="w-full h-11 px-3.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl text-sm font-medium focus:border-[#0F4C5C] outline-none"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#475569] mb-1.5">
                      Solo Move-In Date / Expected Care Start Date
                    </label>
                    <input
                      type="date"
                      value={moveInDate}
                      onChange={(e) => setMoveInDate(e.target.value)}
                      className="w-full h-11 px-3.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl text-sm font-medium focus:border-[#0F4C5C] outline-none"
                    />
                  </div>
                </div>
              </section>

              {/* Section 2: Primary & Secondary Contacts */}
              <section className="space-y-4 border-t border-[#E2E8F0] pt-6">
                <div className="flex items-center gap-2 text-sm font-bold text-[#0F4C5C]">
                  <Phone size={18} />
                  <h2>2. Primary &amp; Secondary Family Next-of-Kin</h2>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-[#475569] mb-1.5">
                      Primary Contact Full Name *
                    </label>
                    <input
                      type="text"
                      value={contactName}
                      onChange={(e) => setContactName(e.target.value)}
                      placeholder="e.g., Adaora Nwosu"
                      className="w-full h-11 px-3.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl text-sm font-medium focus:border-[#0F4C5C] outline-none"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#475569] mb-1.5">
                      Relationship *
                    </label>
                    <select
                      value={contactRelationship}
                      onChange={(e) => setContactRelationship(e.target.value)}
                      className="w-full h-11 px-3.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl text-sm font-medium focus:border-[#0F4C5C] outline-none"
                    >
                      {RELATIONSHIPS.map((rel) => (
                        <option key={rel} value={rel}>
                          {rel}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#475569] mb-1.5">
                      Primary Phone Number *
                    </label>
                    <input
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="+234 803 000 0000"
                      className="w-full h-11 px-3.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl text-sm font-medium focus:border-[#0F4C5C] outline-none tabular-nums"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#475569] mb-1.5">
                      WhatsApp or Email (Optional)
                    </label>
                    <input
                      type="text"
                      value={whatsappOrEmail}
                      onChange={(e) => setWhatsappOrEmail(e.target.value)}
                      placeholder="family@example.com or +234..."
                      className="w-full h-11 px-3.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl text-sm font-medium focus:border-[#0F4C5C] outline-none"
                    />
                  </div>
                </div>

                {/* Secondary NOK */}
                <div className="p-4 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] space-y-3">
                  <p className="text-xs font-bold text-[#1E293B]">
                    Secondary Next-of-Kin {needsLiveInPrep ? "(Required for Tier 4 / Tier 5)" : "(Recommended)"}
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <input
                      type="text"
                      value={secondaryName}
                      onChange={(e) => setSecondaryName(e.target.value)}
                      placeholder="Secondary NOK Full Name"
                      className="h-10 px-3 bg-white border border-[#E2E8F0] rounded-xl text-sm font-medium focus:border-[#0F4C5C] outline-none"
                    />
                    <select
                      value={secondaryRelationship}
                      onChange={(e) => setSecondaryRelationship(e.target.value)}
                      className="h-10 px-3 bg-white border border-[#E2E8F0] rounded-xl text-sm font-medium focus:border-[#0F4C5C] outline-none"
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
                      className="h-10 px-3 bg-white border border-[#E2E8F0] rounded-xl text-sm font-medium focus:border-[#0F4C5C] outline-none tabular-nums"
                    />
                  </div>
                </div>
              </section>

              {/* Section 3: Care Tier, Rank, Subsistence & Daily Activities */}
              <section className="space-y-4 border-t border-[#E2E8F0] pt-6">
                <div className="flex items-center gap-2 text-sm font-bold text-[#0F4C5C]">
                  <CalendarClock size={18} />
                  <h2>3. Service Tier, Caregiver Rank &amp; Daily Activities</h2>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-[#475569] mb-1.5">
                      Service Tier (1–5) *
                    </label>
                    <select
                      value={serviceTier}
                      onChange={(e) => handleTierChange(e.target.value as ServiceTierId)}
                      className="w-full h-11 px-3.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl text-sm font-medium focus:border-[#0F4C5C] outline-none"
                    >
                      {SERVICE_TIERS.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name} ({formatNaira(rateCard.tiers[t.id]?.baseMonthlyNgn ?? t.baseMonthlyNgn)}/mo)
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#475569] mb-1.5">
                      Preferred Caregiver Rank *
                    </label>
                    <select
                      value={liveQuote.rankCode}
                      onChange={(e) => setPreferredRank(e.target.value as CaregiverRankCode)}
                      className="w-full h-11 px-3.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl text-sm font-medium focus:border-[#0F4C5C] outline-none"
                    >
                      {CAREGIVER_RANKS.map((r) => {
                        const disabled = serviceTier === "TIER_5" && !r.tier5SurgeEligible;
                        return (
                          <option key={r.code} value={r.code} disabled={disabled}>
                            {r.label} — {(rateCard.rankMultipliers[r.code] ?? r.multiplier).toFixed(2)}x
                            {disabled ? " (Not eligible for Tier 5)" : ""}
                          </option>
                        );
                      })}
                    </select>
                  </div>

                  {serviceTier === "TIER_5" && (
                    <div>
                      <label className="block text-xs font-semibold text-[#475569] mb-1.5">
                        Tier 5 Enrollment Option *
                      </label>
                      <select
                        value={tier5Block}
                        onChange={(e) => setTier5Block(e.target.value as Tier5BlockOption)}
                        className="w-full h-11 px-3.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl text-sm font-medium focus:border-[#0F4C5C] outline-none"
                      >
                        <option value="STANDBY_ONLY">
                          Standby Retainer Only ({formatNaira(rateCard.tier5.standbyRetainerMonthlyNgn)}/month)
                        </option>
                        <option value="SURGE_3_DAY">
                          Pre-Fund 3-Day Minimum Surge ({formatNaira(rateCard.tier5.minCallOutClientNgn)})
                        </option>
                        <option value="SURGE_7_DAY">
                          Pre-Fund 7-Day Weekly Block ({formatNaira(rateCard.tier5.weeklyBlockClientNgn)})
                        </option>
                        <option value="SURGE_14_DAY">
                          Pre-Fund 14-Day Full Episode ({formatNaira(rateCard.tier5.fullEpisodeClientNgn)})
                        </option>
                      </select>
                    </div>
                  )}

                  <div>
                    <label className="block text-xs font-semibold text-[#475569] mb-1.5">
                      Preferred Care Schedule (WAT) *
                    </label>
                    <select
                      value={scheduleChoice}
                      onChange={(e) => setScheduleChoice(e.target.value)}
                      className="w-full h-11 px-3.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl text-sm font-medium focus:border-[#0F4C5C] outline-none"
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
                      <label className="block text-xs font-semibold text-[#475569] mb-1.5">
                        Specify Custom Hours (12-Hour AM/PM WAT) *
                      </label>
                      <input
                        type="text"
                        value={customSchedule}
                        onChange={(e) => setCustomSchedule(e.target.value)}
                        placeholder="e.g., 09:00 AM – 05:00 PM WAT (Monday to Saturday)"
                        className="w-full h-11 px-3.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl text-sm font-medium focus:border-[#0F4C5C] outline-none"
                      />
                    </div>
                  )}
                </div>

                {needsLiveInPrep && (
                  <div className="p-4 rounded-xl bg-[#E0F2FE]/40 border border-[#BAE6FD] space-y-3">
                    <p className="text-xs font-bold text-[#0F4C5C]">
                      Live-In Subsistence &amp; Accommodation Arrangement
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <button
                        type="button"
                        onClick={() => setSubsistenceOption("HOUSEHOLD_MEALS")}
                        className={`p-3 rounded-xl border text-left cursor-pointer ${
                          subsistenceOption === "HOUSEHOLD_MEALS"
                            ? "bg-[#0F4C5C] text-white border-[#0F4C5C]"
                            : "bg-white text-[#1E293B] border-[#E2E8F0]"
                        }`}
                      >
                        <p className="text-sm font-bold">Household Provides 3 Daily Meals</p>
                        <p
                          className={`text-xs mt-0.5 ${
                            subsistenceOption === "HOUSEHOLD_MEALS" ? "text-teal-100" : "text-[#475569]"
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
                            ? "bg-[#0F4C5C] text-white border-[#0F4C5C]"
                            : "bg-white text-[#1E293B] border-[#E2E8F0]"
                        }`}
                      >
                        <p className="text-sm font-bold">
                          Pay {formatNaira(rateCard.subsistence.dailyFeedingAllowanceNgn)}/Day Feeding Allowance
                        </p>
                        <p
                          className={`text-xs mt-0.5 ${
                            subsistenceOption === "FEEDING_ALLOWANCE" ? "text-teal-100" : "text-[#475569]"
                          }`}
                        >
                          Passed directly to the caregiver
                        </p>
                      </button>
                    </div>
                    <label className="flex items-start gap-2.5 text-xs sm:text-sm text-[#1E293B] cursor-pointer pt-1">
                      <input
                        type="checkbox"
                        checked={privateRestingSpaceConfirmed}
                        onChange={(e) => setPrivateRestingSpaceConfirmed(e.target.checked)}
                        className="mt-0.5 w-4 h-4 accent-[#0F4C5C]"
                      />
                      <span>
                        I confirm that a private, safe resting space will be available for the live-in caregiver during 24-hour shifts (with 7-day caregiver rotation).
                      </span>
                    </label>
                  </div>
                )}

                {/* Live Client Quote Preview */}
                <div className="p-4 rounded-xl bg-[#0F4C5C] text-white flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <p className="text-xs font-semibold text-teal-100 uppercase tracking-wider">
                      Estimated Client Plan Quote ({liveQuote.periodLabel})
                    </p>
                    <p className="text-sm font-semibold mt-0.5">
                      {serviceTier.replace("_", " ")} · {liveQuote.rankCode.replace("_", " ")} ({liveQuote.rankMultiplier.toFixed(2)}x)
                      {liveQuote.feedingAllowanceNgn > 0
                        ? ` + ${formatNaira(liveQuote.feedingAllowanceNgn)} feeding allowance`
                        : ""}
                    </p>
                  </div>
                  <p className="text-2xl font-bold tabular-nums">
                    {formatNaira(liveQuote.totalClientNgn)}
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#475569] mb-2">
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
                              ? "bg-[#0F4C5C] text-white border-[#0F4C5C]"
                              : "bg-[#F8FAFC] text-[#1E293B] border-[#E2E8F0] hover:border-[#0F4C5C]"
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
                  <label className="block text-xs font-semibold text-[#475569] mb-1.5">
                    Mobility, Home Setup &amp; Dietary Notes
                  </label>
                  <textarea
                    rows={3}
                    value={homeNotes}
                    onChange={(e) => setHomeNotes(e.target.value)}
                    placeholder="Share helpful home details (e.g., sudden standing flare-ups, wheelchair or walker use, pre-approved meals to reheat, or best time for an RN call)."
                    className="w-full p-3.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl text-sm font-medium focus:border-[#0F4C5C] outline-none"
                  />
                </div>
              </section>

              {/* Section 4: Key & Home Access + External Escalation Contacts */}
              <section className="space-y-4 border-t border-[#E2E8F0] pt-6">
                <div className="flex items-center gap-2 text-sm font-bold text-[#0F4C5C]">
                  <KeyRound size={18} />
                  <h2>4. Key &amp; Access Protocol + Medical Escalation Contacts</h2>
                </div>
                <p className="text-xs text-[#475569]">
                  Used during standby or sudden call-in surges so VACS caregivers can reach the client safely and escalate urgent health events without delay.
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-[#475569] mb-1.5">
                      Agreed Home Entry Protocol
                    </label>
                    <select
                      value={accessMethod}
                      onChange={(e) => setAccessMethod(e.target.value)}
                      className="w-full h-11 px-3.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl text-sm font-medium focus:border-[#0F4C5C] outline-none"
                    >
                      {ACCESS_METHODS.map((m) => (
                        <option key={m} value={m}>
                          {m}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#475569] mb-1.5">
                      Backup Key Holder / Gate Contact
                    </label>
                    <input
                      type="text"
                      value={backupKeyHolder}
                      onChange={(e) => setBackupKeyHolder(e.target.value)}
                      placeholder="e.g., Estate Security / Auntie Chioma (+234...)"
                      className="w-full h-11 px-3.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl text-sm font-medium focus:border-[#0F4C5C] outline-none"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-[#475569] mb-1.5">
                      Gate / Access Instructions (Do NOT enter confidential PINs in public notes; share via RN verification call)
                    </label>
                    <input
                      type="text"
                      value={accessNotes}
                      onChange={(e) => setAccessNotes(e.target.value)}
                      placeholder="e.g., Call family contact before gate entry; key lockbox on porch"
                      className="w-full h-11 px-3.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl text-sm font-medium focus:border-[#0F4C5C] outline-none"
                    />
                  </div>
                </div>

                <div className="p-4 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] space-y-3">
                  <div className="flex items-center gap-2 text-xs font-bold text-[#1E293B]">
                    <Stethoscope size={15} className="text-[#0F4C5C]" />
                    <span>External Escalation Directory (Personal Nurse, Dietician &amp; Preferred Hospital)</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <input
                      type="text"
                      value={personalNurseName}
                      onChange={(e) => setPersonalNurseName(e.target.value)}
                      placeholder="Personal Nurse Name (Optional)"
                      className="h-10 px-3 bg-white border border-[#E2E8F0] rounded-xl text-sm font-medium focus:border-[#0F4C5C] outline-none"
                    />
                    <input
                      type="tel"
                      value={personalNursePhone}
                      onChange={(e) => setPersonalNursePhone(e.target.value)}
                      placeholder="Personal Nurse Phone"
                      className="h-10 px-3 bg-white border border-[#E2E8F0] rounded-xl text-sm font-medium focus:border-[#0F4C5C] outline-none tabular-nums"
                    />
                    <input
                      type="text"
                      value={dieticianName}
                      onChange={(e) => setDieticianName(e.target.value)}
                      placeholder="Dietician Name / Meal Plan Reference (Optional)"
                      className="h-10 px-3 bg-white border border-[#E2E8F0] rounded-xl text-sm font-medium focus:border-[#0F4C5C] outline-none"
                    />
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <input
                        type="text"
                        value={preferredHospital}
                        onChange={(e) => setPreferredHospital(e.target.value)}
                        placeholder="Preferred Hospital"
                        className="h-10 px-3 bg-white border border-[#E2E8F0] rounded-xl text-sm font-medium focus:border-[#0F4C5C] outline-none"
                      />
                      <input
                        type="tel"
                        value={hospitalPhone}
                        onChange={(e) => setHospitalPhone(e.target.value)}
                        placeholder="Hospital Phone"
                        className="h-10 px-3 bg-white border border-[#E2E8F0] rounded-xl text-sm font-medium focus:border-[#0F4C5C] outline-none tabular-nums"
                      />
                    </div>
                  </div>
                </div>
              </section>

              {/* Section 5: Terms & Agreements */}
              <section className="space-y-3 border-t border-[#E2E8F0] pt-6">
                <div className="p-4 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] flex items-start gap-3">
                  <ShieldCheck size={20} className="text-[#0F4C5C] shrink-0 mt-0.5" />
                  <p className="text-xs text-[#475569] leading-relaxed">
                    VACS provides warm, non-medical home care supervised by Registered Nurses. Caregivers support daily living, meals, mobility, hygiene, and wellness logs — urgent medical care is escalated to your Personal Nurse or Preferred Hospital.
                  </p>
                </div>

                <label className="flex items-start gap-3 p-3.5 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] cursor-pointer text-xs sm:text-sm text-[#1E293B]">
                  <input
                    type="checkbox"
                    checked={nonMedicalAccepted}
                    onChange={(e) => setNonMedicalAccepted(e.target.checked)}
                    className="mt-0.5 w-4 h-4 accent-[#0F4C5C]"
                  />
                  <span>
                    I confirm the care recipient and contact details above are accurate and understand VACS provides non-medical home care supervised by an RN.
                  </span>
                </label>

                <label className="flex items-start gap-3 p-3.5 rounded-xl bg-[#FEF3C7]/40 border border-[#FDE68A] cursor-pointer text-xs sm:text-sm text-[#1E293B]">
                  <input
                    type="checkbox"
                    checked={advancePaymentAccepted}
                    onChange={(e) => setAdvancePaymentAccepted(e.target.checked)}
                    className="mt-0.5 w-4 h-4 accent-[#0F4C5C]"
                  />
                  <span>
                    I agree to VACS <strong className="font-semibold">100% advance settlement</strong> before caregiver dispatch or Tier 5 surge activation.
                  </span>
                </label>

                <label className="flex items-start gap-3 p-3.5 rounded-xl bg-[#FEF3C7]/40 border border-[#FDE68A] cursor-pointer text-xs sm:text-sm text-[#1E293B]">
                  <input
                    type="checkbox"
                    checked={defaultProtectionAccepted}
                    onChange={(e) => setDefaultProtectionAccepted(e.target.checked)}
                    className="mt-0.5 w-4 h-4 accent-[#0F4C5C]"
                  />
                  <span>
                    I acknowledge VACS default protection terms: overdue balances trigger a 12-hour service suspension, a 5% monthly late surcharge, and guarantor follow-up.
                  </span>
                </label>
              </section>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#E2E8F0]">
                <Link
                  to="/plans"
                  className="text-xs font-semibold text-[#475569] hover:text-[#0F4C5C]"
                >
                  &larr; Compare All 5 Care Tiers
                </Link>
                <Button
                  type="submit"
                  disabled={loading}
                  className="h-12 px-7 rounded-xl bg-[#0F4C5C] hover:bg-[#0B3945] text-white text-sm font-semibold gap-2"
                >
                  <ClipboardCheck size={17} />
                  {loading ? "Submitting Care Request..." : "Submit Care Enrollment"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      </div>
    </MainLayout>
  );
}
