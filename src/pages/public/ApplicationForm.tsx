import React, { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { initializeApp, deleteApp } from "firebase/app";
import { getAuth, createUserWithEmailAndPassword, updateProfile, signOut } from "firebase/auth";
import { doc, getFirestore, setDoc } from "firebase/firestore";
import { db, firebaseConfig } from "../../lib/firebase";
import MainLayout from "../../components/layout/MainLayout";
import { Button } from "../../components/ui/Button";
import {
  CheckCircle2,
  Eye,
  EyeOff,
  ShieldCheck,
  User,
  Building2,
  CreditCard,
  Users,
  ArrowRight,
  ArrowLeft,
  AlertCircle,
} from "lucide-react";
import {
  NIGERIAN_BANKS,
  NIGERIAN_STATES_LGA,
  GUARANTOR_ID_TYPES,
  maskBvn,
  computeKycCompletion,
} from "../../lib/vacsTypes";

const DISPATCH_BRANCHES = [
  { id: "owerri", label: "VACS Central Dispatch: Owerri" },
  { id: "lagos", label: "VACS Lagos Hub: Victoria Island" },
  { id: "abuja", label: "VACS Abuja Hub: Wuse II" },
  { id: "portharcourt", label: "VACS Port Harcourt Hub" },
];

const RANK_OPTIONS = [
  {
    value: "PCA",
    label: "Personal Care Assistant (PCA)",
    role: "CAREGIVER",
    portalPath: "/login/caregiver",
    portalName: "Caregiver Portal",
  },
  {
    value: "HCA_I",
    label: "Home Care Assistant I (HCA I)",
    role: "CAREGIVER",
    portalPath: "/login/caregiver",
    portalName: "Caregiver Portal",
  },
  {
    value: "HCA_II",
    label: "Home Care Assistant II (HCA II) - Call In Eligible",
    role: "CAREGIVER",
    portalPath: "/login/caregiver",
    portalName: "Caregiver Portal",
  },
  {
    value: "SCA_I",
    label: "Senior Care Assistant I (SCA I) - Call In Eligible",
    role: "CAREGIVER",
    portalPath: "/login/caregiver",
    portalName: "Caregiver Portal",
  },
  {
    value: "SCA_II",
    label: "Senior Care Assistant II (SCA II) - Call In Eligible",
    role: "CAREGIVER",
    portalPath: "/login/caregiver",
    portalName: "Caregiver Portal",
  },
  {
    value: "RN",
    label: "Registered Nurse Supervisor (RN)",
    role: "RN",
    portalPath: "/login/rn-supervisor",
    portalName: "RN Supervisor Portal",
  },
  {
    value: "COORDINATOR",
    label: "Branch Coordinator (Manager Access)",
    role: "ADMIN",
    portalPath: "/login/coordinator",
    portalName: "Branch Coordinator Portal",
  },
];

function normalizeRankParam(raw: string): string {
  const up = raw.toUpperCase().replace(/[\s-]+/g, "_");
  if (up === "PCA") return "PCA";
  if (up === "HCA") return "HCA_I";
  if (up === "SCA") return "SCA_I";
  return RANK_OPTIONS.some((r) => r.value === up) ? up : "PCA";
}

export default function ApplicationForm() {
  const [searchParams] = useSearchParams();
  const initialParam = (searchParams.get("role") || "HCA_I").toUpperCase();
  const matchedRank = normalizeRankParam(initialParam);

  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [showPassword, setShowPassword] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [loading, setLoading] = useState(false);
  const [submittedRecord, setSubmittedRecord] = useState<any | null>(null);

  // Step 1: Account & Dispatch
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [address, setAddress] = useState("");
  const [stateLga, setStateLga] = useState(NIGERIAN_STATES_LGA[0]);
  const [selectedRank, setSelectedRank] = useState(matchedRank);
  const [branchId, setBranchId] = useState("owerri");

  // Step 2: Bank & Nigerian KYC
  const [bankName, setBankName] = useState(NIGERIAN_BANKS[0]);
  const [accountNumber, setAccountNumber] = useState("");
  const [accountName, setAccountName] = useState("");
  const [nin, setNin] = useState("");
  const [bvn, setBvn] = useState("");
  const [oLevelBody, setOLevelBody] = useState("WAEC");
  const [oLevelYear, setOLevelYear] = useState("");
  const [oLevelExamNumber, setOLevelExamNumber] = useState("");
  const [oLevelGrades, setOLevelGrades] = useState("");
  const [jambRegNumber, setJambRegNumber] = useState("");
  const [jambYear, setJambYear] = useState("");
  const [jambScore, setJambScore] = useState("");
  const [licenseNumber, setLicenseNumber] = useState("");
  const [experience, setExperience] = useState("");

  // Step 3: Guarantors 1 & 2
  const [g1Name, setG1Name] = useState("");
  const [g1Phone, setG1Phone] = useState("");
  const [g1Relationship, setG1Relationship] = useState("");
  const [g1Occupation, setG1Occupation] = useState("");
  const [g1Address, setG1Address] = useState("");
  const [g1IdType, setG1IdType] = useState(GUARANTOR_ID_TYPES[0]);

  const [g2Name, setG2Name] = useState("");
  const [g2Phone, setG2Phone] = useState("");
  const [g2Relationship, setG2Relationship] = useState("");
  const [g2Occupation, setG2Occupation] = useState("");
  const [g2Address, setG2Address] = useState("");
  const [g2IdType, setG2IdType] = useState(GUARANTOR_ID_TYPES[0]);

  // Step 4: Attestation
  const [attested, setAttested] = useState(false);

  useEffect(() => {
    setSelectedRank(normalizeRankParam(initialParam));
  }, [initialParam]);

  const rankMeta =
    RANK_OPTIONS.find((r) => r.value === selectedRank) || RANK_OPTIONS[0];
  const branchMeta =
    DISPATCH_BRANCHES.find((b) => b.id === branchId) || DISPATCH_BRANCHES[0];

  const validateStep1 = () => {
    if (!fullName.trim() || fullName.trim().length < 3) {
      return "Please enter your full legal name.";
    }
    if (!phone.trim() || phone.replace(/\D/g, "").length < 10) {
      return "Please enter a valid Nigerian mobile phone number.";
    }
    const cleanEmail = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return "Please enter a valid email address (this will be your portal sign-in ID).";
    }
    if (!password || password.length < 6) {
      return "Please create a password with at least 6 characters.";
    }
    if (!address.trim()) {
      return "Please enter your residential street address.";
    }
    return "";
  };

  const validateStep2 = () => {
    if (!/^\d{10}$/.test(accountNumber.trim())) {
      return "Please enter a valid 10-digit NUBAN bank account number.";
    }
    if (!accountName.trim()) {
      return "Please enter the account holder name matching your bank.";
    }
    if (!/^\d{11}$/.test(nin.trim())) {
      return "Please enter your 11-digit National Identification Number (NIN).";
    }
    if (!/^\d{11}$/.test(bvn.trim())) {
      return "Please enter your 11-digit Bank Verification Number (BVN). We only store a masked version for safety.";
    }
    if (!oLevelExamNumber.trim() || !oLevelGrades.trim()) {
      return "Please complete your O'Level (WAEC/NECO/NABTEB) exam number and grades summary.";
    }
    if (!jambRegNumber.trim() || !jambScore.trim()) {
      return "Please enter your JAMB registration number and score (or N/A if exempt).";
    }
    return "";
  };

  const validateStep3 = () => {
    if (!g1Name.trim() || !g1Phone.trim() || !g1Relationship.trim() || !g1Address.trim()) {
      return "Please complete all required fields for Guarantor 1.";
    }
    if (!g2Name.trim() || !g2Phone.trim() || !g2Relationship.trim() || !g2Address.trim()) {
      return "Please complete all required fields for Guarantor 2.";
    }
    return "";
  };

  const handleNextStep = () => {
    setErrorMsg("");
    if (step === 1) {
      const err = validateStep1();
      if (err) return setErrorMsg(err);
      setStep(2);
    } else if (step === 2) {
      const err = validateStep2();
      if (err) return setErrorMsg(err);
      setStep(3);
    } else if (step === 3) {
      const err = validateStep3();
      if (err) return setErrorMsg(err);
      setStep(4);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg("");

    const s1Err = validateStep1();
    if (s1Err) {
      setStep(1);
      return setErrorMsg(s1Err);
    }
    const s2Err = validateStep2();
    if (s2Err) {
      setStep(2);
      return setErrorMsg(s2Err);
    }
    const s3Err = validateStep3();
    if (s3Err) {
      setStep(3);
      return setErrorMsg(s3Err);
    }
    if (!attested) {
      return setErrorMsg("Please confirm that all submitted details are true and accurate.");
    }

    setLoading(true);
    const cleanEmail = email.trim().toLowerCase();
    const maskedBvn = maskBvn(bvn.trim());
    const bvnLast4 = bvn.trim().slice(-4);
    const nowIso = new Date().toISOString();
    const appId = `APP-${Date.now()}`;

    const bankInfo = {
      bankName,
      accountNumber: accountNumber.trim(),
      accountName: accountName.trim(),
      verifiedStatus: "PENDING",
    };

    const kyc = {
      nin: nin.trim(),
      ninStatus: "PENDING",
      bvnMasked: maskedBvn,
      bvnLast4,
      bvnStatus: "PENDING",
      oLevel: {
        body: oLevelBody,
        year: oLevelYear.trim() || "N/A",
        examNumber: oLevelExamNumber.trim(),
        gradesSummary: oLevelGrades.trim(),
        status: "PENDING",
      },
      jamb: {
        regNumber: jambRegNumber.trim(),
        year: jambYear.trim() || "N/A",
        score: jambScore.trim(),
        status: "PENDING",
      },
      licenseNumber: licenseNumber.trim() || undefined,
    };

    const guarantors = [
      {
        fullName: g1Name.trim(),
        phone: g1Phone.trim(),
        relationship: g1Relationship.trim(),
        occupation: g1Occupation.trim(),
        address: g1Address.trim(),
        idType: g1IdType,
        idVerified: false,
      },
      {
        fullName: g2Name.trim(),
        phone: g2Phone.trim(),
        relationship: g2Relationship.trim(),
        occupation: g2Occupation.trim(),
        address: g2Address.trim(),
        idType: g2IdType,
        idVerified: false,
      },
    ];

    const completion = computeKycCompletion({
      fullName: fullName.trim(),
      phone: phone.trim(),
      address: address.trim(),
      stateLga,
      bankInfo,
      kyc,
      guarantors,
      guarantorStatus: "PENDING",
    });

    let createdUid: string | null = null;
    const secondaryAppName = `VACSEnrollWorker_${Date.now()}`;
    const secondaryApp = initializeApp(firebaseConfig, secondaryAppName);
    const secondaryAuth = getAuth(secondaryApp);
    const secondaryDb = getFirestore(secondaryApp, firebaseConfig.firestoreDatabaseId);

    try {
      // 1. Provision user credentials cleanly via isolated secondary Firebase Auth app
      const cred = await createUserWithEmailAndPassword(secondaryAuth, cleanEmail, password);
      createdUid = cred.user.uid;
      await updateProfile(cred.user, { displayName: fullName.trim() });

      // Note: Self-created /users/{uid} documents only allow CAREGIVER, RN, or CLIENT on create.
      // Coordinator requests start as CAREGIVER with requestedRole: "ADMIN" and are promoted upon Super Admin approval.
      const initialUserRole = rankMeta.role === "ADMIN" ? "CAREGIVER" : rankMeta.role;

      await setDoc(doc(secondaryDb, "users", createdUid), {
        uid: createdUid,
        fullName: fullName.trim(),
        email: cleanEmail,
        phone: phone.trim(),
        address: address.trim(),
        stateLga,
        role: initialUserRole,
        requestedRole: rankMeta.role,
        rank: rankMeta.label,
        requestedRank: rankMeta.value,
        dispatchedBy: branchMeta.label,
        branchId: branchMeta.id,
        status: "pending_review",
        verificationStatus: "PENDING",
        kitStatus: "PENDING",
        kitVerified: false,
        guarantorStatus: "PENDING",
        guarantorVerified: false,
        kycCompletionPct: completion.pct,
        bankInfo,
        kyc,
        guarantors,
        experience: experience.trim(),
        createdAt: nowIso,
      });

      // 2. Prepare sanitized application payload (zero plaintext password)
      const applicationPayload = {
        id: appId,
        applicantUid: createdUid,
        fullName: fullName.trim(),
        email: cleanEmail,
        phone: phone.trim(),
        address: address.trim(),
        stateLga,
        requestedRank: rankMeta.value,
        rankLabel: rankMeta.label,
        role: rankMeta.role,
        dispatchedBy: branchMeta.label,
        branchId: branchMeta.id,
        status: "PENDING_REVIEW",
        guarantorStatus: "PENDING",
        kycStatus: "PENDING",
        kycCompletionPct: completion.pct,
        bankInfo,
        kyc,
        guarantors,
        experience: experience.trim(),
        createdAt: nowIso,
      };

      // Write to Firestore applications using authenticated secondaryDb or primary db
      let firestoreSaved = false;
      try {
        await setDoc(doc(secondaryDb, "applications", appId), applicationPayload);
        firestoreSaved = true;
      } catch (fsErr) {
        console.warn("Secondary Firestore application write warning, trying primary:", fsErr);
        try {
          await setDoc(doc(db, "applications", appId), applicationPayload);
          firestoreSaved = true;
        } catch (primaryErr) {
          console.warn("Primary Firestore application write warning:", primaryErr);
        }
      }

      // Persist to backend SQLite registry
      const apiRes = await fetch("/api/applications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(applicationPayload),
      });

      if (!apiRes.ok && !firestoreSaved) {
        const apiErr = await apiRes.json().catch(() => ({}));
        throw new Error(apiErr.error || "Unable to save your enrollment record right now.");
      }

      setSubmittedRecord(applicationPayload);
    } catch (err: any) {
      if (err?.code === "auth/email-already-in-use") {
        setErrorMsg(
          "This email address already has a VACS account. Please use a different email or sign in from the Portals Directory."
        );
      } else {
        setErrorMsg(err?.message || "Enrollment submission failed. Please review your entries and try again.");
      }
    } finally {
      try {
        await signOut(secondaryAuth);
      } catch {
        // ignore
      }
      try {
        await deleteApp(secondaryApp);
      } catch {
        // ignore
      }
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
                <h1 className="text-2xl font-bold text-[#1E293B]">
                  Application Sent for Review
                </h1>
                <p className="text-sm text-[#475569] mt-1">
                  Thank you, <span className="font-semibold text-[#1E293B]">{submittedRecord.fullName}</span>. Our nurse supervisor and admin team will now review your application.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl p-5 text-sm">
              <div>
                <p className="text-xs font-semibold text-[#475569]">Application ID</p>
                <p className="font-mono font-bold text-[#1E293B] mt-0.5">{submittedRecord.id}</p>
              </div>
              <div>
                <p className="text-xs font-semibold text-[#475569]">Selected Role &amp; Rank</p>
                <p className="font-semibold text-[#1E293B] mt-0.5">{submittedRecord.rankLabel}</p>
              </div>
              <div>
                <p className="text-xs font-semibold text-[#475569]">Hub Location</p>
                <p className="font-semibold text-[#1E293B] mt-0.5">{submittedRecord.dispatchedBy}</p>
              </div>
              <div>
                <p className="text-xs font-semibold text-[#475569]">Account &amp; Guarantor Status</p>
                <div className="flex flex-wrap gap-2 mt-1">
                  <span className="px-2.5 py-0.5 rounded-md bg-[#FEF3C7] text-[#92400E] border border-[#FDE68A] text-xs font-semibold">
                    Pending Review
                  </span>
                  <span className="px-2.5 py-0.5 rounded-md bg-[#FEF3C7] text-[#92400E] border border-[#FDE68A] text-xs font-semibold">
                    Guarantor Check Pending
                  </span>
                </div>
              </div>
            </div>

            <div className="bg-[#E0F2FE]/50 border border-[#BAE6FD] rounded-xl p-4 text-xs sm:text-sm text-[#212E61] font-medium leading-relaxed">
              Your portal login is ready for <span className="font-bold">{submittedRecord.email}</span>. After approval, sign in through your staff portal link below.
            </div>

            <div className="flex flex-wrap gap-3 pt-2">
              <Link to={rankMeta.portalPath}>
                <Button className="h-11 px-5 rounded-xl bg-[#212E61] hover:bg-[#1A2550] text-white text-sm font-semibold">
                  Go to {rankMeta.portalName}
                </Button>
              </Link>
              <Link to="/portals">
                <Button variant="outline" className="h-11 px-5 rounded-xl text-sm font-semibold">
                  View All Portals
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
        <div className="max-w-3xl mx-auto space-y-5">
          <div className="bg-white border border-[#E2E8F0] rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <p className="text-xs sm:text-sm text-[#475569] font-medium">
              <span className="font-semibold text-[#1E293B]">Careers Application:</span> Applying for a Caregiver, RN, or Coordinator role. Need home care for a family member instead?
            </p>
            <Link to="/enroll" className="shrink-0">
              <Button variant="outline" className="h-10 px-4 rounded-xl text-xs font-semibold">
                Enroll a Client &rarr;
              </Button>
            </Link>
          </div>
        <div className="bg-white border border-[#E2E8F0] rounded-2xl overflow-hidden shadow-sm">
          {/* Header */}
          <div className="bg-[#212E61] p-6 sm:p-8 text-white">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <Link to="/careers" className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-100 hover:text-white mb-1.5">
                  <ArrowLeft size={14} /> Back to Careers
                </Link>
                <p className="text-xs font-semibold uppercase tracking-wider text-teal-100">
                  Visiting Angels Caregivers Solutions · Nigeria Careers
                </p>
                <h1 className="text-2xl sm:text-[28px] font-bold tracking-tight mt-1">
                  Caregiver &amp; Staff Application
                </h1>
              </div>
              <span className="px-3 py-1.5 rounded-lg bg-white/15 text-xs font-semibold">
                Step {step} of 4
              </span>
            </div>

            {/* Step Tabs */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mt-6">
              {[
                { num: 1, title: "1. Account & Hub" },
                { num: 2, title: "2. Bank & KYC" },
                { num: 3, title: "3. Guarantors" },
                { num: 4, title: "4. Review & Submit" },
              ].map((s) => (
                <div
                  key={s.num}
                  className={`px-3 py-2 rounded-lg text-xs font-semibold text-center ${
                    step === s.num
                      ? "bg-white text-[#212E61]"
                      : step > s.num
                      ? "bg-emerald-500/30 text-white border border-emerald-300/40"
                      : "bg-white/10 text-teal-100"
                  }`}
                >
                  {s.title}
                </div>
              ))}
            </div>
          </div>

          <form onSubmit={handleSubmit} className="p-6 sm:p-8 space-y-6">
            {errorMsg && (
              <div className="p-4 rounded-xl bg-[#FEE2E2] border border-[#FECACA] text-[#991B1B] text-sm font-medium flex items-start gap-2.5">
                <AlertCircle size={18} className="shrink-0 mt-0.5" />
                <span>{errorMsg}</span>
              </div>
            )}

            {/* STEP 1: ACCOUNT & DISPATCH */}
            {step === 1 && (
              <div className="space-y-5">
                <div className="flex items-center gap-2 text-sm font-bold text-[#212E61]">
                  <User size={18} />
                  <h2>Personal Details &amp; Portal Account</h2>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-[#475569] mb-1.5">
                      Full Legal Name *
                    </label>
                    <input
                      type="text"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="e.g., Ngozi Blessing Eze"
                      className="w-full h-11 px-3.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl text-sm font-medium focus:border-[#212E61] outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#475569] mb-1.5">
                      Phone Number *
                    </label>
                    <input
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="e.g., +234 803 123 4567"
                      className="w-full h-11 px-3.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl text-sm font-medium focus:border-[#212E61] outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#475569] mb-1.5">
                      Email Address (Sign-In ID) *
                    </label>
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="ngozi.eze@example.com"
                      className="w-full h-11 px-3.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl text-sm font-medium focus:border-[#212E61] outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#475569] mb-1.5">
                      Create Password (min. 6 characters) *
                    </label>
                    <div className="relative">
                      <input
                        type={showPassword ? "text" : "password"}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Create a secure password"
                        className="w-full h-11 pl-3.5 pr-11 bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl text-sm font-medium focus:border-[#212E61] outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        className="absolute right-2 top-1/2 -translate-y-1/2 w-9 h-9 flex items-center justify-center text-[#475569] cursor-pointer"
                        aria-label={showPassword ? "Hide password" : "Show password"}
                      >
                        {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                      </button>
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#475569] mb-1.5">
                      Role &amp; Rank *
                    </label>
                    <select
                      value={selectedRank}
                      onChange={(e) => setSelectedRank(e.target.value)}
                      className="w-full h-11 px-3.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl text-sm font-medium focus:border-[#212E61] outline-none"
                    >
                      {RANK_OPTIONS.map((r) => (
                        <option key={r.value} value={r.value}>
                          {r.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#475569] mb-1.5">
                      Dispatched By (Hub / Branch) *
                    </label>
                    <select
                      value={branchId}
                      onChange={(e) => setBranchId(e.target.value)}
                      className="w-full h-11 px-3.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl text-sm font-medium focus:border-[#212E61] outline-none"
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
                      className="w-full h-11 px-3.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl text-sm font-medium focus:border-[#212E61] outline-none"
                    >
                      {NIGERIAN_STATES_LGA.map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#475569] mb-1.5">
                      Home Residential Address *
                    </label>
                    <input
                      type="text"
                      value={address}
                      onChange={(e) => setAddress(e.target.value)}
                      placeholder="House number, street, town"
                      className="w-full h-11 px-3.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl text-sm font-medium focus:border-[#212E61] outline-none"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* STEP 2: BANK & NIGERIAN KYC */}
            {step === 2 && (
              <div className="space-y-6">
                <div className="space-y-4">
                  <div className="flex items-center gap-2 text-sm font-bold text-[#212E61]">
                    <CreditCard size={18} />
                    <h2>Bank Payout Details</h2>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-[#475569] mb-1.5">
                        Nigerian Bank *
                      </label>
                      <select
                        value={bankName}
                        onChange={(e) => setBankName(e.target.value)}
                        className="w-full h-11 px-3.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl text-sm font-medium focus:border-[#212E61] outline-none"
                      >
                        {NIGERIAN_BANKS.map((bk) => (
                          <option key={bk} value={bk}>
                            {bk}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#475569] mb-1.5">
                        10-Digit Account Number *
                      </label>
                      <input
                        type="text"
                        maxLength={10}
                        value={accountNumber}
                        onChange={(e) => setAccountNumber(e.target.value.replace(/\D/g, ""))}
                        placeholder="0123456789"
                        className="w-full h-11 px-3.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl text-sm font-mono font-semibold focus:border-[#212E61] outline-none tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#475569] mb-1.5">
                        Account Name *
                      </label>
                      <input
                        type="text"
                        value={accountName}
                        onChange={(e) => setAccountName(e.target.value)}
                        placeholder="Matches bank records"
                        className="w-full h-11 px-3.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl text-sm font-medium focus:border-[#212E61] outline-none"
                      />
                    </div>
                  </div>
                </div>

                <div className="space-y-4 border-t border-[#E2E8F0] pt-5">
                  <div className="flex items-center gap-2 text-sm font-bold text-[#212E61]">
                    <ShieldCheck size={18} />
                    <h2>Identity &amp; Academic Records (Nigeria KYC)</h2>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-[#475569] mb-1.5">
                        11-Digit NIN *
                      </label>
                      <input
                        type="text"
                        maxLength={11}
                        value={nin}
                        onChange={(e) => setNin(e.target.value.replace(/\D/g, ""))}
                        placeholder="11 digits"
                        className="w-full h-11 px-3.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl text-sm font-mono font-semibold focus:border-[#212E61] outline-none tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#475569] mb-1.5">
                        11-Digit BVN (Stored Masked) *
                      </label>
                      <input
                        type="text"
                        maxLength={11}
                        value={bvn}
                        onChange={(e) => setBvn(e.target.value.replace(/\D/g, ""))}
                        placeholder="11 digits (masked before save)"
                        className="w-full h-11 px-3.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl text-sm font-mono font-semibold focus:border-[#212E61] outline-none tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#475569] mb-1.5">
                        O'Level Exam Body *
                      </label>
                      <select
                        value={oLevelBody}
                        onChange={(e) => setOLevelBody(e.target.value)}
                        className="w-full h-11 px-3.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl text-sm font-medium focus:border-[#212E61] outline-none"
                      >
                        <option value="WAEC">WAEC</option>
                        <option value="NECO">NECO</option>
                        <option value="NABTEB">NABTEB</option>
                      </select>
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-[#475569] mb-1.5">
                          O'Level Exam Year
                        </label>
                        <input
                          type="text"
                          value={oLevelYear}
                          onChange={(e) => setOLevelYear(e.target.value)}
                          placeholder="e.g. 2019"
                          className="w-full h-11 px-3.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl text-sm font-medium focus:border-[#212E61] outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-[#475569] mb-1.5">
                          Exam Number *
                        </label>
                        <input
                          type="text"
                          value={oLevelExamNumber}
                          onChange={(e) => setOLevelExamNumber(e.target.value)}
                          placeholder="Exam #"
                          className="w-full h-11 px-3.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl text-sm font-medium focus:border-[#212E61] outline-none"
                        />
                      </div>
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-semibold text-[#475569] mb-1.5">
                        O'Level Grades Summary *
                      </label>
                      <input
                        type="text"
                        value={oLevelGrades}
                        onChange={(e) => setOLevelGrades(e.target.value)}
                        placeholder="e.g., English B3, Biology B2, Maths C4, Chemistry C5"
                        className="w-full h-11 px-3.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl text-sm font-medium focus:border-[#212E61] outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#475569] mb-1.5">
                        JAMB Reg Number *
                      </label>
                      <input
                        type="text"
                        value={jambRegNumber}
                        onChange={(e) => setJambRegNumber(e.target.value)}
                        placeholder="e.g., 2020114592AB (or N/A)"
                        className="w-full h-11 px-3.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl text-sm font-medium focus:border-[#212E61] outline-none"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-[#475569] mb-1.5">
                          JAMB Year
                        </label>
                        <input
                          type="text"
                          value={jambYear}
                          onChange={(e) => setJambYear(e.target.value)}
                          placeholder="e.g. 2020"
                          className="w-full h-11 px-3.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl text-sm font-medium focus:border-[#212E61] outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-[#475569] mb-1.5">
                          JAMB Score *
                        </label>
                        <input
                          type="text"
                          value={jambScore}
                          onChange={(e) => setJambScore(e.target.value)}
                          placeholder="e.g. 245"
                          className="w-full h-11 px-3.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl text-sm font-medium focus:border-[#212E61] outline-none"
                        />
                      </div>
                    </div>
                    {(selectedRank === "RN" || selectedRank.startsWith("SCA")) && (
                      <div className="sm:col-span-2">
                        <label className="block text-xs font-semibold text-[#475569] mb-1.5">
                          NMCN / Care License Number (Optional for SCA, Needed for RN)
                        </label>
                        <input
                          type="text"
                          value={licenseNumber}
                          onChange={(e) => setLicenseNumber(e.target.value)}
                          placeholder="e.g., NMCN-RN-2026-4410"
                          className="w-full h-11 px-3.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl text-sm font-medium focus:border-[#212E61] outline-none"
                        />
                      </div>
                    )}
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-semibold text-[#475569] mb-1.5">
                        Care Experience Summary (Optional)
                      </label>
                      <textarea
                        rows={2}
                        value={experience}
                        onChange={(e) => setExperience(e.target.value)}
                        placeholder="Briefly describe your home care, nursing, or branch operations background..."
                        className="w-full p-3.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl text-sm font-medium focus:border-[#212E61] outline-none"
                      />
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* STEP 3: GUARANTORS 1 & 2 */}
            {step === 3 && (
              <div className="space-y-6">
                <div className="flex items-center gap-2 text-sm font-bold text-[#212E61]">
                  <Users size={18} />
                  <h2>Two Nigerian Guarantors Required</h2>
                </div>

                {/* Guarantor 1 */}
                <div className="p-4 sm:p-5 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] space-y-4">
                  <p className="text-sm font-bold text-[#1E293B]">Guarantor 1 Details</p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <input
                      type="text"
                      placeholder="Full Legal Name *"
                      value={g1Name}
                      onChange={(e) => setG1Name(e.target.value)}
                      className="w-full h-11 px-3.5 bg-white border border-[#E2E8F0] rounded-xl text-sm font-medium"
                    />
                    <input
                      type="tel"
                      placeholder="Mobile Phone Number *"
                      value={g1Phone}
                      onChange={(e) => setG1Phone(e.target.value)}
                      className="w-full h-11 px-3.5 bg-white border border-[#E2E8F0] rounded-xl text-sm font-medium"
                    />
                    <input
                      type="text"
                      placeholder="Relationship (e.g., Uncle, Mentor) *"
                      value={g1Relationship}
                      onChange={(e) => setG1Relationship(e.target.value)}
                      className="w-full h-11 px-3.5 bg-white border border-[#E2E8F0] rounded-xl text-sm font-medium"
                    />
                    <input
                      type="text"
                      placeholder="Occupation / Workplace"
                      value={g1Occupation}
                      onChange={(e) => setG1Occupation(e.target.value)}
                      className="w-full h-11 px-3.5 bg-white border border-[#E2E8F0] rounded-xl text-sm font-medium"
                    />
                    <input
                      type="text"
                      placeholder="Residential Address *"
                      value={g1Address}
                      onChange={(e) => setG1Address(e.target.value)}
                      className="w-full h-11 px-3.5 bg-white border border-[#E2E8F0] rounded-xl text-sm font-medium"
                    />
                    <select
                      value={g1IdType}
                      onChange={(e) => setG1IdType(e.target.value)}
                      className="w-full h-11 px-3.5 bg-white border border-[#E2E8F0] rounded-xl text-sm font-medium"
                    >
                      {GUARANTOR_ID_TYPES.map((t) => (
                        <option key={t} value={t}>
                          {t}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Guarantor 2 */}
                <div className="p-4 sm:p-5 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] space-y-4">
                  <p className="text-sm font-bold text-[#1E293B]">Guarantor 2 Details</p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <input
                      type="text"
                      placeholder="Full Legal Name *"
                      value={g2Name}
                      onChange={(e) => setG2Name(e.target.value)}
                      className="w-full h-11 px-3.5 bg-white border border-[#E2E8F0] rounded-xl text-sm font-medium"
                    />
                    <input
                      type="tel"
                      placeholder="Mobile Phone Number *"
                      value={g2Phone}
                      onChange={(e) => setG2Phone(e.target.value)}
                      className="w-full h-11 px-3.5 bg-white border border-[#E2E8F0] rounded-xl text-sm font-medium"
                    />
                    <input
                      type="text"
                      placeholder="Relationship (e.g., Community Elder, Sibling) *"
                      value={g2Relationship}
                      onChange={(e) => setG2Relationship(e.target.value)}
                      className="w-full h-11 px-3.5 bg-white border border-[#E2E8F0] rounded-xl text-sm font-medium"
                    />
                    <input
                      type="text"
                      placeholder="Occupation / Workplace"
                      value={g2Occupation}
                      onChange={(e) => setG2Occupation(e.target.value)}
                      className="w-full h-11 px-3.5 bg-white border border-[#E2E8F0] rounded-xl text-sm font-medium"
                    />
                    <input
                      type="text"
                      placeholder="Residential Address *"
                      value={g2Address}
                      onChange={(e) => setG2Address(e.target.value)}
                      className="w-full h-11 px-3.5 bg-white border border-[#E2E8F0] rounded-xl text-sm font-medium"
                    />
                    <select
                      value={g2IdType}
                      onChange={(e) => setG2IdType(e.target.value)}
                      className="w-full h-11 px-3.5 bg-white border border-[#E2E8F0] rounded-xl text-sm font-medium"
                    >
                      {GUARANTOR_ID_TYPES.map((t) => (
                        <option key={t} value={t}>
                          {t}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>
            )}

            {/* STEP 4: REVIEW & SUBMIT */}
            {step === 4 && (
              <div className="space-y-5">
                <div className="flex items-center gap-2 text-sm font-bold text-[#212E61]">
                  <Building2 size={18} />
                  <h2>Review Your Application</h2>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl p-5 text-sm">
                  <div>
                    <p className="text-xs font-semibold text-[#475569]">Applicant</p>
                    <p className="font-bold text-[#1E293B] mt-0.5">{fullName}</p>
                    <p className="text-xs text-[#475569]">{email} · {phone}</p>
                  </div>
                  <div>
                    <p className="text-xs font-semibold text-[#475569]">Rank &amp; Dispatch Hub</p>
                    <p className="font-bold text-[#1E293B] mt-0.5">{rankMeta.label}</p>
                    <p className="text-xs text-[#475569]">{branchMeta.label}</p>
                  </div>
                  <div>
                    <p className="text-xs font-semibold text-[#475569]">Bank Payout</p>
                    <p className="font-semibold text-[#1E293B] mt-0.5">
                      {bankName} · {accountNumber}
                    </p>
                    <p className="text-xs text-[#475569]">{accountName}</p>
                  </div>
                  <div>
                    <p className="text-xs font-semibold text-[#475569]">KYC &amp; Academic</p>
                    <p className="font-semibold text-[#1E293B] mt-0.5 font-mono">
                      NIN: {nin} · BVN: {maskBvn(bvn)}
                    </p>
                    <p className="text-xs text-[#475569]">
                      {oLevelBody} ({oLevelExamNumber}) · JAMB: {jambScore}
                    </p>
                  </div>
                  <div className="sm:col-span-2 border-t border-[#E2E8F0] pt-3">
                    <p className="text-xs font-semibold text-[#475569]">Guarantors Submitted</p>
                    <p className="text-xs text-[#1E293B] font-medium mt-1">
                      1. {g1Name} ({g1Relationship}): {g1Phone} &nbsp;|&nbsp; 2. {g2Name} ({g2Relationship}): {g2Phone}
                    </p>
                  </div>
                </div>

                <label className="flex items-start gap-3 p-4 rounded-xl bg-[#FEF3C7]/40 border border-[#FDE68A] cursor-pointer text-sm text-[#1E293B]">
                  <input
                    type="checkbox"
                    checked={attested}
                    onChange={(e) => setAttested(e.target.checked)}
                    className="mt-1 w-4 h-4 accent-[#212E61]"
                  />
                  <span>
                    I confirm my personal, bank, ID, school, and guarantor details are true. My account stays in <span className="font-semibold">Pending Review</span> until verified by VACS.
                  </span>
                </label>
              </div>
            )}

            {/* Navigation Buttons */}
            <div className="pt-4 border-t border-[#E2E8F0] flex flex-wrap items-center justify-between gap-3">
              {step > 1 ? (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setErrorMsg("");
                    setStep((s) => (s > 1 ? ((s - 1) as 1 | 2 | 3 | 4) : 1));
                  }}
                  className="h-11 px-5 rounded-xl text-sm font-semibold gap-2"
                >
                  <ArrowLeft size={16} /> Back
                </Button>
              ) : (
                <Link
                  to="/portals"
                  className="text-xs font-semibold text-[#212E61] hover:underline"
                >
                  Already have a staff account? Sign in at Portals Directory
                </Link>
              )}

              {step < 4 ? (
                <Button
                  type="button"
                  onClick={handleNextStep}
                  className="h-11 px-6 rounded-xl bg-[#212E61] hover:bg-[#1A2550] text-white text-sm font-semibold gap-2 ml-auto"
                >
                  Continue <ArrowRight size={16} />
                </Button>
              ) : (
                <Button
                  type="submit"
                  disabled={loading}
                  className="h-11 px-6 rounded-xl bg-[#212E61] hover:bg-[#1A2550] text-white text-sm font-semibold gap-2 ml-auto"
                >
                  {loading ? "Submitting Application..." : "Submit Career Application"}
                </Button>
              )}
            </div>
          </form>
        </div>
        </div>
      </div>
    </MainLayout>
  );
}
