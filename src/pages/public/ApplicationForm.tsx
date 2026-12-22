import React, { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { initializeApp, deleteApp } from "firebase/app";
import {
  getAuth,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  updateProfile,
  signOut,
} from "firebase/auth";
import {
  addDoc,
  collection,
  doc,
  getDoc,
  getFirestore,
  initializeFirestore,
  memoryLocalCache,
  setDoc,
  type Firestore,
} from "firebase/firestore";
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
import { findDispatchHub, useDispatchHubs } from "../../lib/nigeriaLocations";
import { NigeriaLocationSelector } from "../../components/ui/NigeriaLocationSelector";

const RANK_OPTIONS = [
  {
    value: "PCA",
    label: "Personal Care Assistant (PCA)",
    role: "CAREGIVER",
    portalPath: "/login/caregiver",
    portalName: "Caregiver Portal",
  },
  {
    value: "HCA",
    label: "Home Care Assistant (HCA) - Call-In Eligible",
    role: "CAREGIVER",
    portalPath: "/login/caregiver",
    portalName: "Caregiver Portal",
  },
  {
    value: "SCA_I",
    label: "Senior Care Assistant I (SCA I) - Call-In Eligible",
    role: "CAREGIVER",
    portalPath: "/login/caregiver",
    portalName: "Caregiver Portal",
  },
  {
    value: "SCA_II",
    label: "Senior Care Assistant II (SCA II) - Call-In Eligible",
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
    value: "HM",
    label: "Academy Head Master (HM)",
    role: "HM",
    portalPath: "/login/head-master",
    portalName: "Head Master Portal",
  },
  {
    value: "COORDINATOR",
    label: "Branch Coordinator (Scheduling & Hub Operations)",
    role: "ADMIN",
    portalPath: "/login/coordinator",
    portalName: "Branch Coordinator Portal",
  },
  {
    value: "HR",
    label: "HR & Compliance Manager",
    role: "HR",
    portalPath: "/login/hr",
    portalName: "HR & Compliance Portal",
  },
];

function normalizeRankParam(raw: string): string {
  const up = raw.toUpperCase().replace(/[\s-]+/g, "_");
  if (up === "HCA_II" || up === "HCA2" || up === "HCA") return "HCA";
  if (up === "HCA_I" || up === "HCA1" || up === "PCA") return "PCA";
  if (up === "SCA") return "SCA_I";
  if (up === "HEAD_MASTER" || up === "HEADMASTER" || up === "HM") return "HM";
  return RANK_OPTIONS.some((r) => r.value === up) ? up : "PCA";
}

function stripUndefinedDeep<T>(value: T): T {
  if (Array.isArray(value)) {
    return value
      .filter((item) => item !== undefined)
      .map((item) => stripUndefinedDeep(item)) as unknown as T;
  }
  if (value && typeof value === "object") {
    const clean: Record<string, any> = {};
    for (const [key, val] of Object.entries(value as Record<string, any>)) {
      if (val !== undefined) {
        clean[key] = stripUndefinedDeep(val);
      }
    }
    return clean as T;
  }
  return value;
}

export default function ApplicationForm() {
  const [searchParams] = useSearchParams();
  const initialParam = (searchParams.get("role") || "PCA").toUpperCase();
  const matchedRank = normalizeRankParam(initialParam);

  const [step, setStep] = useState<1 | 2 | 3>(1);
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

  // Step 2: Nigerian ID & Academic Records (NIN, O'Level, JAMB) - Bank & Guarantors filled post-hire
  const [nin, setNin] = useState("");
  const [oLevelBody, setOLevelBody] = useState("WAEC");
  const [oLevelYear, setOLevelYear] = useState("");
  const [oLevelExamNumber, setOLevelExamNumber] = useState("");
  const [oLevelGrades, setOLevelGrades] = useState("");
  const [jambRegNumber, setJambRegNumber] = useState("");
  const [jambYear, setJambYear] = useState("");
  const [jambScore, setJambScore] = useState("");
  const [licenseNumber, setLicenseNumber] = useState("");
  const [experience, setExperience] = useState("");

  // Step 3: Attestation
  const [attested, setAttested] = useState(false);

  useEffect(() => {
    setSelectedRank(normalizeRankParam(initialParam));
  }, [initialParam]);

  const dispatchBranches = useDispatchHubs();

  const rankMeta =
    RANK_OPTIONS.find((r) => r.value === selectedRank) || RANK_OPTIONS[0];
  const branchMeta = findDispatchHub(branchId, dispatchBranches);

  const validateStep1 = () => {
    const cleanName = fullName.trim();
    if (!cleanName || cleanName.length < 3) {
      return "Please enter your full legal name.";
    }
    if (cleanName.length > 100) {
      return "Please shorten your full name to 100 letters or fewer.";
    }
    const cleanPhone = phone.trim();
    if (!cleanPhone || cleanPhone.replace(/\D/g, "").length < 10) {
      return "Please enter a valid Nigerian mobile phone number.";
    }
    if (cleanPhone.length > 40) {
      return "Please enter a shorter phone number.";
    }
    const cleanEmail = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail) || cleanEmail.length > 200) {
      return "Please enter a valid email address (this will be your portal sign-in ID).";
    }
    if (!password || password.length < 6) {
      return "Please create a password with at least 6 characters.";
    }
    const cleanAddr = address.trim();
    if (!cleanAddr) {
      return "Please enter your residential street address.";
    }
    if (cleanAddr.length > 200) {
      return "Please shorten your home address to 200 characters or fewer.";
    }
    return "";
  };

  const validateStep2 = () => {
    if (!/^\d{11}$/.test(nin.trim())) {
      return "Please enter your 11-digit National Identification Number (NIN).";
    }
    if (!oLevelExamNumber.trim() || !oLevelGrades.trim()) {
      return "Please complete your O'Level (WAEC/NECO/NABTEB) exam number and grades summary.";
    }
    if (!jambRegNumber.trim() || !jambScore.trim()) {
      return "Please enter your JAMB registration number and score (or N/A if exempt).";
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
    if (!attested) {
      return setErrorMsg("Please confirm that all submitted details are true and accurate.");
    }

    setLoading(true);
    const cleanEmail = email.trim().toLowerCase();
    const cleanName = fullName.trim().slice(0, 100);
    const cleanPhone = phone.trim().slice(0, 40);
    const cleanAddress = address.trim().slice(0, 200);
    const cleanExperience = experience.trim();
    const cleanLicense = licenseNumber.trim();
    const nowIso = new Date().toISOString();
    const appId = `APP-${Date.now()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;

    const bankInfo = {
      bankName: "",
      accountNumber: "",
      accountName: "",
      verifiedStatus: "PENDING",
    };

    const kyc: Record<string, any> = {
      nin: nin.trim(),
      ninStatus: "PENDING",
      bvnMasked: "",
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
      ...(cleanLicense ? { licenseNumber: cleanLicense } : {}),
    };

    const guarantors: any[] = [];

    const completion = computeKycCompletion({
      fullName: cleanName,
      phone: cleanPhone,
      address: cleanAddress,
      stateLga,
      bankInfo,
      kyc,
      guarantors,
      guarantorStatus: "PENDING",
    });

    let createdUid: string | null = null;
    let existingAccount = false;
    const secondaryAppName = `VACSEnrollWorker_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const secondaryApp = initializeApp(firebaseConfig, secondaryAppName);
    const secondaryAuth = getAuth(secondaryApp);
    let secondaryDb: Firestore;
    try {
      secondaryDb = initializeFirestore(
        secondaryApp,
        {
          ignoreUndefinedProperties: true,
          localCache: memoryLocalCache(),
          experimentalAutoDetectLongPolling: true,
        },
        firebaseConfig.firestoreDatabaseId
      );
    } catch {
      secondaryDb = getFirestore(secondaryApp, firebaseConfig.firestoreDatabaseId);
    }

    // Note: Self-created /users/{uid} documents only allow CAREGIVER, RN, or CLIENT on create.
    // Coordinator, HR, and Head Master requests start as CAREGIVER with requestedRole and are promoted upon Super Admin approval.
    const initialUserRole =
      rankMeta.role === "ADMIN" || rankMeta.role === "HR" || rankMeta.role === "HM"
        ? "CAREGIVER"
        : rankMeta.role;

    const buildUserDoc = (uid: string) =>
      stripUndefinedDeep({
        uid,
        fullName: cleanName.slice(0, 100),
        email: cleanEmail.slice(0, 200),
        phone: cleanPhone.slice(0, 40),
        address: cleanAddress.slice(0, 200),
        stateLga: stateLga.slice(0, 120),
        role: initialUserRole,
        userType: "STAFF",
        requestedRole: rankMeta.role,
        rank: rankMeta.label.slice(0, 80),
        requestedRank: rankMeta.value.slice(0, 80),
        dispatchedBy: branchMeta.label.slice(0, 120),
        branchId: branchMeta.id.slice(0, 60),
        applicationId: appId,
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
        experience: cleanExperience,
        createdAt: nowIso,
      });

    try {
      // 1. Provision or attach user credentials cleanly via isolated secondary Firebase Auth app
      try {
        const cred = await createUserWithEmailAndPassword(secondaryAuth, cleanEmail, password);
        createdUid = cred.user.uid;
        try {
          await updateProfile(cred.user, { displayName: cleanName.slice(0, 100) });
        } catch (profileErr) {
          console.warn("Secondary profile displayName notice:", profileErr);
        }
        await cred.user.getIdToken(true).catch(() => {});
      } catch (authErr: any) {
        const authErrStr = String(authErr?.code || authErr?.message || "");
        if (authErrStr.includes("email-already-in-use")) {
          existingAccount = true;
          try {
            const signInCred = await signInWithEmailAndPassword(secondaryAuth, cleanEmail, password);
            createdUid = signInCred.user.uid;
            await signInCred.user.getIdToken(true).catch(() => {});
          } catch {
            // Applicant already has an account with a different password; continue application intake without overwriting it
            createdUid = null;
          }
        } else if (authErrStr.includes("weak-password")) {
          throw new Error("Please choose a password with at least 6 characters.");
        } else if (authErrStr.includes("invalid-email")) {
          throw new Error("Please enter a valid email address format.");
        } else {
          console.warn("Secondary auth notice, proceeding with application intake:", authErr);
        }
      }

      // 1b. Create Firestore /users/{uid} document when missing (separate from Auth creation)
      if (createdUid) {
        try {
          let userDocMissing = !existingAccount;
          if (existingAccount) {
            const existingSnap = await getDoc(doc(secondaryDb, "users", createdUid));
            userDocMissing = !existingSnap.exists();
          }
          if (userDocMissing) {
            await setDoc(doc(secondaryDb, "users", createdUid), buildUserDoc(createdUid));
          }
        } catch (userDocErr) {
          console.warn("Firestore user profile creation notice:", userDocErr);
        }
      }

      // 2. Prepare sanitized application payload (zero plaintext password, zero undefined fields)
      const applicationPayload = stripUndefinedDeep({
        id: appId,
        applicantUid: createdUid,
        fullName: cleanName,
        email: cleanEmail,
        phone: cleanPhone,
        address: cleanAddress,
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
        experience: cleanExperience,
        createdAt: nowIso,
      });

      // 3. Persist to backend SQLite registry FIRST so the record is guaranteed safe
      let apiSaved = false;
      let apiFailureReason = "";
      try {
        const apiRes = await fetch("/api/applications", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(applicationPayload),
        });
        if (apiRes.ok) {
          apiSaved = true;
        } else {
          const apiErr = await apiRes.json().catch(() => null);
          apiFailureReason = apiErr?.message || apiErr?.error || `Status ${apiRes.status}`;
          console.warn("API application intake notice:", apiFailureReason);
        }
      } catch (apiErr: any) {
        apiFailureReason = apiErr?.message || "Server request failed";
        console.warn("API application post error:", apiErr);
      }

      // 4. Also persist to Firestore applications collection
      let firestoreSaved = false;
      let firestoreFailureReason = "";
      try {
        if (createdUid) {
          await setDoc(doc(secondaryDb, "applications", appId), applicationPayload);
          firestoreSaved = true;
        } else {
          await setDoc(doc(db, "applications", appId), applicationPayload);
          firestoreSaved = true;
        }
      } catch (fsErr: any) {
        firestoreFailureReason = fsErr?.message || "Firestore write failed";
        console.warn("Firestore application write notice:", fsErr);
        // Fallback: retry public intake without applicantUid if secondary auth context rejected
        if (createdUid) {
          try {
            await setDoc(doc(db, "applications", appId), {
              ...applicationPayload,
              applicantUid: null,
            });
            firestoreSaved = true;
          } catch (fallbackErr) {
            console.warn("Firestore fallback application write notice:", fallbackErr);
          }
        }
      }

      // 5. Send real-time notification strictly to HR, Super Admin, and RN Supervisor
      try {
        const notifDb = createdUid ? secondaryDb : db;
        await addDoc(collection(notifDb, "notifications"), {
          type: "APPLICATION_SUBMITTED",
          title: "New Staff Application",
          text: `${cleanName} applied for ${rankMeta.label} at ${branchMeta.label}.`,
          message: `${cleanName} applied for ${rankMeta.label} at ${branchMeta.label}.`,
          severity: "INFO",
          read: false,
          branchId: branchMeta.id,
          appId,
          targetRole: "HR",
          allowedRoles: ["HR", "SUPERADMIN", "RN"],
          createdAt: nowIso,
          targetUrl: "/admin/hr/applicants",
          targetUrls: {
            HR: `/admin/hr/applicants?appId=${encodeURIComponent(appId)}`,
            SUPERADMIN: `/admin/superadmin/enrollments?queue=careers&appId=${encodeURIComponent(appId)}`,
            RN: `/admin/rm/enrollments?queue=careers&appId=${encodeURIComponent(appId)}`,
          },
        });
      } catch (notifErr) {
        console.warn("Notification stream write notice:", notifErr);
      }

      if (!apiSaved && !firestoreSaved) {
        console.error("Both application saves failed:", {
          apiFailureReason,
          firestoreFailureReason,
        });
        throw new Error(
          "We could not save your application right now. Please check your internet connection and try again."
        );
      }

      setSubmittedRecord({ ...applicationPayload, existingAccount });
    } catch (err: any) {
      let friendly =
        err?.message || "We could not send your application. Please check your details and try again.";
      if (friendly.includes("email-already-in-use")) {
        friendly =
          "An account with this email already exists. Please try submitting again or sign in from the Portals page.";
      }
      setErrorMsg(friendly);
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
        <div className="min-h-dvh bg-[#F8FAFC] pt-20 sm:pt-24 lg:pt-32 pb-20 px-4 sm:px-6 font-sans">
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
                  Thank you, <span className="font-semibold text-[#1E293B]">{submittedRecord.fullName}</span>. Our nurse supervisor and Super Admin team will now review your application.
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
                <p className="text-xs font-semibold text-[#475569]">Application &amp; KYC Status</p>
                <div className="flex flex-wrap gap-2 mt-1">
                  <span className="px-2.5 py-0.5 rounded-md bg-[#FEF3C7] text-[#92400E] border border-[#FDE68A] text-xs font-semibold">
                    Pending Review
                  </span>
                  <span className="px-2.5 py-0.5 rounded-md bg-[#FEF3C7] text-[#92400E] border border-[#FDE68A] text-xs font-semibold">
                    KYC Verification Pending
                  </span>
                </div>
              </div>
            </div>

            <div className="bg-[#E0F2FE]/50 border border-[#BAE6FD] rounded-xl p-4 text-xs sm:text-sm text-[#212E61] font-medium leading-relaxed">
              {submittedRecord.existingAccount ? (
                <p>
                  We found an existing VACS login for <span className="font-bold">{submittedRecord.email}</span>. Your staff application is under review by Super Admin and Nurse Supervisor. Once approved, sign in directly with your existing password.
                </p>
              ) : (
                <p>
                  Your portal login is ready for <span className="font-bold">{submittedRecord.email}</span>. Once our team approves your application, sign in using your email and the password you just created.
                </p>
              )}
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
      <div className="min-h-dvh bg-[#F8FAFC] pt-20 sm:pt-24 lg:pt-32 pb-20 px-4 sm:px-6 font-sans text-[#1E293B]">
        <div className="max-w-3xl mx-auto space-y-5">
          <div className="bg-white border border-[#E2E8F0] rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <p className="text-xs sm:text-sm text-[#475569] font-medium">
              <span className="font-semibold text-[#1E293B]">Careers Application:</span> Applying for a Caregiver, RN, or Coordinator role. Need home care for a family member instead?
            </p>
            <Link to="/enroll" className="shrink-0">
              <Button variant="outline" className="h-10 px-4 rounded-xl text-xs font-semibold">
                Client Signup &rarr;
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
                Step {step} of 3
              </span>
            </div>

            {/* Step Tabs */}
            <div className="grid grid-cols-3 gap-2 mt-6">
              {[
                { num: 1, title: "1. Account & Hub" },
                { num: 2, title: "2. ID & Academics" },
                { num: 3, title: "3. Review & Submit" },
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
                      {dispatchBranches.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="md:col-span-2">
                    <NigeriaLocationSelector
                      value={stateLga}
                      onChange={setStateLga}
                      onHubSuggest={setBranchId}
                      label="Region, State & Area (LGA)"
                    />
                  </div>
                  <div className="md:col-span-2">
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

            {/* STEP 2: NIGERIAN KYC & ACADEMICS */}
            {step === 2 && (
              <div className="space-y-6">
                <div className="space-y-4">
                  <div className="flex items-center gap-2 text-sm font-bold text-[#212E61]">
                    <ShieldCheck size={18} />
                    <h2>Identity &amp; Academic Records (NIN &amp; O'Level)</h2>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-semibold text-[#475569] mb-1.5">
                        11-Digit National Identification Number (NIN) *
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

            {/* STEP 3: REVIEW & SUBMIT */}
            {step === 3 && (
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
                  <div className="sm:col-span-2">
                    <p className="text-xs font-semibold text-[#475569]">KYC &amp; Academic</p>
                    <p className="font-semibold text-[#1E293B] mt-0.5 font-mono">
                      NIN: {nin}
                    </p>
                    <p className="text-xs text-[#475569] mt-1">
                      {oLevelBody} ({oLevelExamNumber}) · JAMB Score: {jambScore}
                    </p>
                    <p className="text-[11px] text-[#86602B] mt-2 font-medium">
                      * Bank payout details and guarantors will be filled out post-hire upon successful onboarding.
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
                    I confirm my personal, NIN, and school details are true. My account stays in <span className="font-semibold">Pending Review</span> until verified by VACS.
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
                    setStep((s) => (s > 1 ? ((s - 1) as 1 | 2 | 3) : 1));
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

              {step < 3 ? (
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
