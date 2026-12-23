import React, { useEffect, useMemo, useState } from "react";
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import {
  ArrowLeft,
  ArrowRight,
  Award,
  BookOpen,
  Calendar,
  CheckCircle2,
  Clock,
  Eye,
  EyeOff,
  FileCheck2,
  Gift,
  GraduationCap,
  LogOut,
  Phone,
  ShieldAlert,
  ShieldCheck,
  Users,
} from "lucide-react";
import {
  getStoredReferralAttribution,
  normalizeReferralHandle,
  setStoredReferralAttribution,
  validateUsernameFormat,
} from "../../lib/referralEngine";
import {
  checkUsernameAvailabilityDual,
  completeAtomicUserIdentitySetup,
} from "../../lib/identityClient";
import {
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  updateProfile,
} from "firebase/auth";
import { doc, getDoc, setDoc } from "firebase/firestore";
import { auth, db, handleFirestoreError, OperationType } from "../../lib/firebase";
import { isValidEmailFormat, normalizeLoginIdentifier } from "../../lib/autoUsers";
import {
  ACADEMY_TIERS,
  TIERED_ACADEMY_COURSES,
  type AcademyTierId,
} from "../../lib/academyTieredCurriculum";
import { loadOrCreateCertRecord } from "../../lib/academyClientStore";
import { detectExistingAcademyUser, type DetectedAcademyUser } from "../../lib/academyUserDetector";
import {
  COURSE_PROGRAM_SUMMARY,
  STUDY_LIBRARY_UNITS,
} from "../../lib/academyStudyLibrary";
import MainLayout from "../../components/layout/MainLayout";
import { SEOHead } from "../../components/SEOHead";
import Logo from "../../components/ui/Logo";
import { Button } from "../../components/ui/Button";
import AcademyModule from "../../components/care/AcademyModule";
import AcademyQuickNav from "../../components/care/academy/AcademyQuickNav";
import { NigeriaLocationSelector } from "../../components/ui/NigeriaLocationSelector";
import vacsAcademyHeroImg from "../../assets/images/vacs_academy_training_1796231198360.jpg";

interface AcademyPortalPageProps {
  user?: any;
  onLogout?: () => Promise<void> | void;
}

function getStaffPortalHome(user: any): string | null {
  if (!user) return null;
  const roleUpper = String(user?.role || "").toUpperCase();
  const isSuper =
    user?.isSuper === true ||
    String(user?.email || "").toLowerCase().trim() === "princewill.iwuoha@gmail.com";
  if (isSuper) return "/admin/superadmin";
  if (roleUpper === "ADMIN" || roleUpper === "COORDINATOR") return "/admin/coordinator";
  if (roleUpper === "RN") return "/admin/rm";
  if (roleUpper === "HR") return "/admin/hr";
  if (roleUpper === "HM" || roleUpper === "HEAD_MASTER") return "/admin/hm";
  if (roleUpper === "CAREGIVER") return "/portal/caregiver";
  return null;
}

export default function AcademyPortalPage({ user, onLogout }: AcademyPortalPageProps) {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [authMode, setAuthMode] = useState<"register" | "login">("register");
  const [selectedProspectusTierId, setSelectedProspectusTierId] =
    useState<AcademyTierId>("TIER_1");
  const [fullName, setFullName] = useState("");
  const [username, setUsername] = useState("");
  const [usernameStatus, setUsernameStatus] = useState<{
    state: "idle" | "checking" | "available" | "taken" | "invalid";
    message?: string;
  }>({ state: "idle" });
  const [phone, setPhone] = useState("");
  const [stateLga, setStateLga] = useState("Imo State: Owerri Municipal");
  const [branchId, setBranchId] = useState("owerri");
  const [emailInput, setEmailInput] = useState("");
  const [staffIdInput, setStaffIdInput] = useState("");
  const [existingMatch, setExistingMatch] = useState<DetectedAcademyUser | null>(null);
  const [checkingExisting, setCheckingExisting] = useState(false);
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [referralCode, setReferralCode] = useState<string>(() => {
    const fromUrl = normalizeReferralHandle(searchParams.get("ref") || "");
    if (fromUrl) return fromUrl;
    return getStoredReferralAttribution()?.code || getStoredReferralAttribution()?.handle || "";
  });
  const [referralStatus, setReferralStatus] = useState<{
    state: "idle" | "checking" | "valid" | "invalid";
    handle?: string;
    message?: string;
  }>({ state: "idle" });
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const location = useLocation();
  const [resetSent, setResetSent] = useState(false);
  const [resetLoading, setResetLoading] = useState(false);

  useEffect(() => {
    if (!location.hash) return;
    const id = location.hash.replace(/^#/, "");
    const el = document.getElementById(id);
    if (el) {
      window.setTimeout(() => {
        el.scrollIntoView({ behavior: "smooth", block: "start" });
      }, 120);
    }
  }, [location.hash]);

  useEffect(() => {
    const cleanEmail = emailInput.trim().toLowerCase();
    const cleanStaffId = staffIdInput.trim().toUpperCase();
    if (authMode !== "register" || (!cleanStaffId && !cleanEmail.includes("@"))) {
      setExistingMatch(null);
      return;
    }
    let active = true;
    const timer = window.setTimeout(async () => {
      setCheckingExisting(true);
      const match = await detectExistingAcademyUser({
        email: cleanEmail.includes("@") ? cleanEmail : undefined,
        staffId: cleanStaffId || undefined,
      });
      if (active) {
        setExistingMatch(match.found ? match : null);
        setCheckingExisting(false);
      }
    }, 380);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [emailInput, staffIdInput, authMode]);

  useEffect(() => {
    const fromUrl = normalizeReferralHandle(searchParams.get("ref") || "");
    if (fromUrl) {
      setStoredReferralAttribution(fromUrl);
      setReferralCode(fromUrl);
      setAuthMode("register");
    }
  }, [searchParams]);

  useEffect(() => {
    const raw = username.trim();
    if (!raw) {
      setUsernameStatus({ state: "idle" });
      return;
    }
    const fmt = validateUsernameFormat(raw);
    if (!fmt.valid) {
      setUsernameStatus({ state: "invalid", message: fmt.error });
      return;
    }
    let active = true;
    setUsernameStatus({ state: "checking" });
    const t = window.setTimeout(async () => {
      const res = await checkUsernameAvailabilityDual(
        fmt.normalized,
        auth.currentUser?.uid || undefined
      );
      if (!active) return;
      setUsernameStatus({
        state: res.available ? "available" : "taken",
        message: res.message,
      });
    }, 280);
    return () => {
      active = false;
      window.clearTimeout(t);
    };
  }, [username]);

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
          setStoredReferralAttribution(canonical);
          setReferralStatus({
            state: "valid",
            handle: canonical,
            message: `Referred by ${canonical}${data.username ? ` (@${data.username})` : ""} · Your 5% tuition discount is ready.`,
          });
        } else {
          setReferralStatus({
            state: "invalid",
            message: "We could not find that referral code or username. Check it or leave blank.",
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

  const isAuthenticated = Boolean(user && !user.needsProfile);
  const isStaff =
    Boolean(user) &&
    (user?.isSuper === true ||
      ["ADMIN", "COORDINATOR", "RN", "HR", "HM", "HEAD_MASTER", "CAREGIVER"].includes(
        String(user?.role || "").toUpperCase()
      ) ||
      String(user?.userType || "").toUpperCase() === "STAFF");
  const staffPortalHome = getStaffPortalHome(user);

  const selectedProspectusTier = useMemo(
    () =>
      ACADEMY_TIERS.find((t) => t.tierId === selectedProspectusTierId) ||
      ACADEMY_TIERS[0],
    [selectedProspectusTierId]
  );

  const selectedProspectusCourses = useMemo(
    () =>
      TIERED_ACADEMY_COURSES.filter(
        (c) => c.tierId === selectedProspectusTier.tierId
      ).sort((a, b) => a.orderIndex - b.orderIndex),
    [selectedProspectusTier.tierId]
  );

  const scrollToAdmissions = (mode: "register" | "login") => {
    setAuthMode(mode);
    setError("");
    const el = document.getElementById("admissions-desk");
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    const cleanEmail = normalizeLoginIdentifier(emailInput);
    if (!isValidEmailFormat(cleanEmail)) {
      setError("Enter a valid email address or staff username.");
      return;
    }
    setLoading(true);
    try {
      const cred = await signInWithEmailAndPassword(auth, cleanEmail, password);
      const userSnap = await getDoc(doc(db, "users", cred.user.uid)).catch(() => null);
      const userData = userSnap && userSnap.exists() ? userSnap.data() : null;
      const roleUpper = String(userData?.role || "").toUpperCase();

      // Recover missing Firestore user profile if an earlier registration left Auth without a user doc
      if (!userData && !cleanEmail.endsWith(".test") && cleanEmail !== "princewill.iwuoha@gmail.com") {
        const fallbackName = (cred.user.displayName || cleanEmail.split("@")[0] || "Academy Student").slice(0, 100);
        const recoveredProfile = {
          uid: cred.user.uid,
          fullName: fallbackName,
          email: cleanEmail,
          role: "ACADEMY_STUDENT",
          userType: "PUBLIC",
          status: "ACTIVE",
          createdAt: new Date().toISOString(),
        };
        try {
          await setDoc(doc(db, "users", cred.user.uid), recoveredProfile);
        } catch (fsErr) {
          handleFirestoreError(fsErr, OperationType.CREATE, `users/${cred.user.uid}`);
        }
        navigate("/portal/student", { replace: true });
        return;
      }

      if (
        roleUpper === "ACADEMY_STUDENT" ||
        (![
          "ADMIN",
          "COORDINATOR",
          "HR",
          "HM",
          "HEAD_MASTER",
          "RN",
          "CAREGIVER",
          "CLIENT",
        ].includes(roleUpper) &&
          userData?.isSuper !== true)
      ) {
        navigate("/portal/student", { replace: true });
      }
    } catch (err: any) {
      let msg = "Email or password did not match.";
      if (err?.code === "auth/too-many-requests") {
        msg = "Too many sign-in tries. Please wait a few minutes.";
      } else if (err?.message && !String(err?.code || "").startsWith("auth/")) {
        msg = err.message;
      }
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  const handlePublicRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    const cleanName = fullName.trim().slice(0, 100);
    const cleanEmail = emailInput.trim().toLowerCase();
    const cleanPhone = phone.trim().slice(0, 40);
    const unameFmt = validateUsernameFormat(username);

    if (cleanName.length < 3) {
      setError("Please enter your full name as it should appear on your certificate.");
      return;
    }
    if (!unameFmt.valid) {
      setError(unameFmt.error || "Please choose a unique username (3–20 lowercase letters, numbers, or underscores).");
      return;
    }
    if (!isValidEmailFormat(cleanEmail)) {
      setError("Please enter a valid email address.");
      return;
    }
    if (password.length < 6) {
      setError("Password must be at least 6 characters long.");
      return;
    }
    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setLoading(true);
    let createdAuthUser: any = null;
    try {
      const avail = await checkUsernameAvailabilityDual(unameFmt.normalized);
      if (!avail.available) {
        setError(avail.message);
        setLoading(false);
        return;
      }

      const detected = await detectExistingAcademyUser({
        email: cleanEmail,
        staffId: staffIdInput.trim().toUpperCase() || undefined,
      });
      if (detected.found) {
        setExistingMatch(detected);
        setError(
          detected.isExistingStaff
            ? `We found your existing VACS staff record${detected.staffId ? ` (${detected.staffId})` : ""}. Your Academy training is free — please switch to Sign In so we keep your staff account and rank.`
            : "We found an existing Academy account for this email. Please switch to Sign In above."
        );
        setLoading(false);
        return;
      }

      const cred = await createUserWithEmailAndPassword(auth, cleanEmail, password);
      createdAuthUser = cred.user;
      await updateProfile(cred.user, { displayName: cleanName }).catch(() => {});
      const idToken = await cred.user.getIdToken().catch(() => null);

      const activeRefInput =
        referralStatus.state === "valid"
          ? referralStatus.handle
          : normalizeReferralHandle(referralCode) || undefined;

      try {
        await completeAtomicUserIdentitySetup({
          uid: cred.user.uid,
          email: cleanEmail,
          fullName: cleanName,
          role: "ACADEMY_STUDENT",
          usernameInput: unameFmt.normalized,
          referralCodeInput: activeRefInput,
          programType: "ACADEMY",
          profilePatch: {
            userType: "PUBLIC",
            status: "ACTIVE",
            stateLga: (stateLga || "Imo State: Owerri Municipal").slice(0, 120),
            branchId: branchId || "owerri",
            ...(cleanPhone ? { phone: cleanPhone } : {}),
          },
          idToken,
        });
      } catch (setupErr: any) {
        await createdAuthUser.delete().catch(() => {});
        throw setupErr;
      }

      await loadOrCreateCertRecord(cred.user.uid, {
        name: cleanName,
        userType: "PUBLIC",
      }).catch(() => {});
      const qs = new URLSearchParams({
        name: cleanName,
        userType: "PUBLIC",
        email: cleanEmail,
      });
      fetch(`/api/academy/curriculum/${encodeURIComponent(cred.user.uid)}?${qs.toString()}`).catch(() => {});
      fetch("/api/academy/welcome", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId: cred.user.uid,
          email: cleanEmail,
          fullName: cleanName,
          userType: "PUBLIC",
          stateLga,
        }),
      }).catch(() => {});
      navigate("/portal/student", { replace: true });
    } catch (err: any) {
      if (err?.code === "auth/email-already-in-use") {
        setError("This email already has an account. Switch to Staff & Student Sign In above.");
      } else {
        setError(err?.message || "Could not create your student account right now.");
      }
    } finally {
      setLoading(false);
    }
  };

  const handleCompleteStudentSetup = async () => {
    const activeAuthUser = auth.currentUser;
    if (!activeAuthUser) return;
    const unameFmt = validateUsernameFormat(username);
    if (!unameFmt.valid) {
      setError(unameFmt.error || "Please enter a unique username below before finishing setup.");
      return;
    }
    setLoading(true);
    setError("");
    try {
      const resolvedName = (
        fullName.trim() ||
        activeAuthUser.displayName ||
        (activeAuthUser.email ? activeAuthUser.email.split("@")[0] : "") ||
        "Academy Student"
      ).slice(0, 100);
      const resolvedEmail = (activeAuthUser.email || emailInput.trim()).toLowerCase();
      const activeRefInput =
        referralStatus.state === "valid"
          ? referralStatus.handle
          : normalizeReferralHandle(referralCode) || undefined;
      const idToken = await activeAuthUser.getIdToken().catch(() => null);

      await completeAtomicUserIdentitySetup({
        uid: activeAuthUser.uid,
        email: resolvedEmail,
        fullName: resolvedName,
        role: "ACADEMY_STUDENT",
        usernameInput: unameFmt.normalized,
        referralCodeInput: activeRefInput,
        programType: "ACADEMY",
        profilePatch: {
          userType: "PUBLIC",
          status: "ACTIVE",
          stateLga: (stateLga || "Imo State: Owerri Municipal").slice(0, 120),
          branchId: branchId || "owerri",
        },
        idToken,
      });

      await loadOrCreateCertRecord(activeAuthUser.uid, {
        name: resolvedName,
        userType: "PUBLIC",
      }).catch(() => {});
      const qs = new URLSearchParams({
        name: resolvedName,
        userType: "PUBLIC",
        email: resolvedEmail,
      });
      fetch(`/api/academy/curriculum/${encodeURIComponent(activeAuthUser.uid)}?${qs.toString()}`).catch(() => {});
      fetch("/api/academy/welcome", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId: activeAuthUser.uid,
          email: resolvedEmail,
          fullName: resolvedName,
          userType: "PUBLIC",
          stateLga,
        }),
      }).catch(() => {});
      navigate("/portal/student", { replace: true });
    } catch (err: any) {
      setError(err?.message || "Could not finish your student profile.");
    } finally {
      setLoading(false);
    }
  };

  const handlePasswordReset = async () => {
    const cleanEmail = normalizeLoginIdentifier(emailInput);
    if (!isValidEmailFormat(cleanEmail)) {
      setError("Enter your email address first, then click Forgot password.");
      return;
    }
    setResetLoading(true);
    setResetSent(false);
    setError("");
    try {
      await sendPasswordResetEmail(auth, cleanEmail);
      setResetSent(true);
    } catch (err: any) {
      setError(err?.message || "Could not send password reset email.");
    } finally {
      setResetLoading(false);
    }
  };

  if (isAuthenticated && !isStaff) {
    return <Navigate to="/portal/student" replace />;
  }

  if (isAuthenticated) {
    return (
      <div className="min-h-screen bg-[#F7F8FA] text-[#263044] font-sans flex flex-col">
        <SEOHead
          title="VACS Training Academy | 4-Level Certification Portal"
          description="Complete your VACS Academy prep notes, pass timed proctored assessments, and earn verifiable non-medical home care credentials."
        />

        {/* Clean Single-Row Portal Top Bar */}
        <header className="sticky top-0 z-40 bg-white border-b border-[#E6EAF0]">
          <div className="max-w-5xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <Link to="/" className="shrink-0" aria-label="Visiting Angels Home">
                <Logo size="sm" showWordmark subtitle="Training Academy" />
              </Link>
            </div>

            <div className="flex items-center gap-2 sm:gap-3 shrink-0">
              <div className="hidden md:flex flex-col text-right mr-1">
                <span className="text-xs font-bold text-[#212E61] truncate max-w-[180px]">
                  {user?.fullName || user?.email}
                </span>
                <span className="text-[11px] font-medium text-[#667085]">
                  {isStaff ? "Staff Account · Schooling Track" : "Academy Student Account"}
                </span>
              </div>

              {staffPortalHome && (
                <Link
                  to={staffPortalHome}
                  className="inline-flex items-center gap-1.5 h-10 px-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] hover:bg-white text-xs font-semibold text-[#212E61] whitespace-nowrap transition-colors"
                >
                  <ArrowLeft size={14} />
                  <span className="hidden sm:inline">My Staff Portal</span>
                  <span className="sm:hidden">Portal</span>
                </Link>
              )}

              <Link
                to="/verify-certificate"
                className="hidden sm:inline-flex items-center gap-1.5 h-10 px-3 rounded-xl border border-[#E6EAF0] bg-white hover:bg-[#F7F8FA] text-xs font-semibold text-[#212E61] whitespace-nowrap transition-colors"
              >
                <Award size={14} />
                <span>Verify Certificate</span>
              </Link>

              <button
                type="button"
                onClick={() => (onLogout ? onLogout() : auth.signOut())}
                className="inline-flex items-center gap-1.5 h-10 px-3 rounded-xl border border-[#E6EAF0] bg-white hover:bg-[#FEE2E2] hover:border-[#FECACA] hover:text-[#991B1B] text-xs font-semibold text-[#667085] whitespace-nowrap cursor-pointer transition-colors"
              >
                <LogOut size={14} />
                <span>Sign Out</span>
              </button>
            </div>
          </div>
        </header>

        <main className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-8">
          <AcademyModule user={user} />
        </main>
      </div>
    );
  }

  return (
    <MainLayout>
      <SEOHead
        title="VACS Training E-Academy | 4-Level Non-Medical Caregiver School"
        description="Official front portal for VACS Training Academy in Nigeria. Explore our 4 caregiving levels (PCA to SCA II), study pace options, school fees, admissions steps, and student sign in."
      />

      {/* 1. School Front Portal Hero Banner */}
      <section
        id="top"
        className="pt-[64px] sm:pt-[80px] lg:pt-[116px] bg-[#F5F7FA] border-b border-[#E6EAF0]"
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14 lg:py-16">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
            {/* Left Zone: School Identity, Manifesto & Direct Admissions Actions */}
            <div className="lg:col-span-7 flex flex-col justify-center space-y-5 min-w-0">
              <p className="text-xs font-bold text-[#86602B] tracking-wide">
                Visiting Angels Training School &middot; Owerri &amp; Online E-Academy
              </p>

              <h1 className="text-[clamp(2rem,4vw,3.35rem)] font-extrabold text-[#212E61] leading-[1.08] tracking-tight">
                VACS School of Home Care.
                <br />
                <span className="text-[#86602B]">Learn Step by Step.</span>
              </h1>

              <p className="text-base sm:text-lg text-[#263044] max-w-2xl leading-relaxed font-medium">
                A 4-level caregiver school built around real home visits, safety checks, and Nurse Eunice guidance. Study at your own pace — 1 chapter a day by default, 5 chapters a day, or unlimited.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <Button
                  type="button"
                  variant="gold"
                  size="lg"
                  onClick={() => scrollToAdmissions("register")}
                  className="rounded-xl px-6 gap-2 shadow-sm whitespace-nowrap shrink-0"
                >
                  <span>Enroll as New Student</span>
                  <ArrowRight size={17} />
                </Button>

                <button
                  type="button"
                  onClick={() => scrollToAdmissions("login")}
                  className="inline-flex items-center justify-center min-h-[48px] px-6 rounded-xl border border-[#212E61]/25 bg-white text-[#212E61] text-sm font-semibold hover:bg-[#EEF6F6] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Student &amp; Staff Sign In
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-1 text-sm font-semibold">
                <a
                  href="#school-levels"
                  className="text-[#212E61] hover:text-[#86602B] inline-flex items-center gap-1.5 transition-colors py-1"
                >
                  <BookOpen size={15} />
                  <span>Explore 4 Training Levels</span>
                </a>
              </div>
            </div>

            {/* Right Zone: Campus Classroom Visual Frame */}
            <div className="lg:col-span-5 flex flex-col">
              <div className="relative flex-1 min-h-[260px] sm:min-h-[320px] lg:min-h-[380px] rounded-2xl overflow-hidden border border-[#E6EAF0] bg-[#212E61] shadow-sm">
                <img
                  src={vacsAcademyHeroImg}
                  alt="VACS Supervising Registered Nurse instructing two caregiver students during a practical home-care training session"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover object-center"
                />
                <div
                  className="absolute inset-0 bg-gradient-to-t from-[#18234C]/90 via-[#18234C]/35 to-transparent"
                  aria-hidden="true"
                />
                <div className="absolute inset-x-0 bottom-0 p-5 sm:p-6 text-white space-y-1">
                  <p className="text-xs font-bold text-[#CEA663]">
                    Practical Caregiver Training · Nigeria
                  </p>
                  <p className="text-sm sm:text-base font-bold leading-snug">
                    51 Study Chapters &middot; 4 Timed Certification Exams &middot; Nurse-Guided Standards
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. 4-Column Academic Structure Strip */}
      <section className="bg-[#212E61] text-white border-b border-[#18234C]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 lg:gap-0 lg:divide-x lg:divide-white/15">
          <div className="flex items-center lg:justify-center gap-3.5 px-2 lg:px-5">
            <div className="w-10 h-10 rounded-xl bg-white/10 text-[#CEA663] flex items-center justify-center shrink-0">
              <Calendar size={20} />
            </div>
            <div className="min-w-0 tabular-nums">
              <p className="text-sm font-bold text-white leading-tight">
                {COURSE_PROGRAM_SUMMARY.totalMonthsLabel}
              </p>
              <p className="text-xs text-white/80 leading-tight mt-0.5">
                Paced Weekly Study Schedule
              </p>
            </div>
          </div>

          <div className="flex items-center lg:justify-center gap-3.5 px-2 lg:px-5">
            <div className="w-10 h-10 rounded-xl bg-white/10 text-[#CEA663] flex items-center justify-center shrink-0">
              <BookOpen size={20} />
            </div>
            <div className="min-w-0 tabular-nums">
              <p className="text-sm font-bold text-white leading-tight">
                {COURSE_PROGRAM_SUMMARY.totalSubjects} Weekly Subjects
              </p>
              <p className="text-xs text-white/80 leading-tight mt-0.5">
                {COURSE_PROGRAM_SUMMARY.totalChapters} Chapters &amp; {COURSE_PROGRAM_SUMMARY.totalHours}h Study
              </p>
            </div>
          </div>

          <div className="flex items-center lg:justify-center gap-3.5 px-2 lg:px-5">
            <div className="w-10 h-10 rounded-xl bg-white/10 text-[#CEA663] flex items-center justify-center shrink-0">
              <GraduationCap size={20} />
            </div>
            <div className="min-w-0 tabular-nums">
              <p className="text-sm font-bold text-white leading-tight">
                4 Progressive Levels
              </p>
              <p className="text-xs text-white/80 leading-tight mt-0.5">
                PCA, HCA, SCA I &amp; SCA II
              </p>
            </div>
          </div>

          <div className="flex items-center lg:justify-center gap-3.5 px-2 lg:px-5">
            <div className="w-10 h-10 rounded-xl bg-white/10 text-[#CEA663] flex items-center justify-center shrink-0">
              <Award size={20} />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-bold text-white leading-tight">
                Verified School IDs
              </p>
              <p className="text-xs text-white/80 leading-tight mt-0.5">
                Public Certificate Lookup
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 3. High-Level 4-Level Program Overview (Full lessons live inside the Student Classroom) */}
      <section
        id="school-levels"
        className="py-14 sm:py-18 px-4 sm:px-6 lg:px-8 bg-white border-b border-[#E6EAF0] scroll-mt-24"
      >
        <div className="max-w-7xl mx-auto space-y-8">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-5">
            <div className="max-w-2xl space-y-2">
              <p className="text-xs font-bold text-[#86602B] tracking-wide">
                4 Progressive Caregiver Ranks
              </p>
              <h2 className="text-2xl sm:text-3xl font-bold text-[#212E61] tracking-tight">
                Training Levels Built Around Real Care Tiers
              </h2>
              <p className="text-sm sm:text-base text-[#475569] leading-relaxed">
                Start at Level 1 (PCA) and grow step by step. Weekly lessons, chapters, practical labs, and exam guides open inside your private Student Classroom once enrolled.
              </p>
            </div>
            <Link
              to="/login/student"
              className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 rounded-xl border border-[#212E61]/25 bg-white hover:bg-[#EEF6F6] text-xs font-bold text-[#212E61] whitespace-nowrap shrink-0 transition-colors"
            >
              <span>Already Enrolled? Sign In</span>
              <ArrowRight size={14} />
            </Link>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {[
              {
                tier: ACADEMY_TIERS[0],
                careTier: "Tier 1 · Companionship (~6 Hrs Daily)",
                rankLabel: "PCA · Personal Care Assistant",
                carePrice: "₦100,000 / mo client care tier",
                highlights: [
                  "Warm companionship, conversation & Mind Jog games",
                  "Meal reheating, hydration reminders & light housekeeping",
                  "Daily care log & Registered Nurse quality review",
                  "Companionship & home safety only — no bathing or vitals checks",
                ],
              },
              {
                tier: ACADEMY_TIERS[1],
                careTier: "Tier 2 · Assisted Living (~8 Hrs Daily)",
                rankLabel: "HCA · Home Care Assistant",
                carePrice: "₦140,000 / mo client care tier",
                highlights: [
                  "Personal hygiene, bathing, grooming & dressing support",
                  "Meal prep, guided daily exercise & safe indoor transfers",
                  "Daily wellness checks (Temp, BP, HR, SpO2) with RN review",
                  "Includes safe glove removal & compression stocking training",
                ],
              },
              {
                tier: ACADEMY_TIERS[2],
                careTier: "Tier 3 · Intensive Care (~12 Hrs Daily)",
                rankLabel: "SCA I · Senior Care Assistant I",
                carePrice: "₦185,000 / mo client care tier",
                highlights: [
                  "Extended 12-hour day or night intensive home support",
                  "Continuous wellness tracking (Temp, BP, HR, SpO2) & RN review",
                  "Accompanied errands, clinic visits & memory/dementia support",
                  "Scheduled relief handovers & structured Nurse SBAR calls",
                ],
              },
              {
                tier: ACADEMY_TIERS[3],
                careTier: "Tier 4 · Live-In 24/7 (7-Day Rotation)",
                rankLabel: "SCA II · Senior Care Assistant II",
                carePrice: "₦240,000 / mo client care tier",
                highlights: [
                  "Round-the-clock live-in care & 7-day caregiver rotation mastery",
                  "Day-and-night wellness tracking with priority RN escalation",
                  "Verified digital shift handovers between rotating caregivers",
                  "Peer coaching, bedside comfort & quality assurance leadership",
                ],
              },
            ].map(({ tier, careTier, rankLabel, highlights }) => (
              <div
                key={tier.tierId}
                className="rounded-2xl border border-[#E6EAF0] bg-[#FAFBFD] p-6 flex flex-col justify-between gap-5"
              >
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold">
                    <span className="text-[#86602B]">{careTier}</span>
                    <span className="text-[#212E61] tabular-nums">
                      Pass {tier.passMarkPct}% &middot; ₦{tier.publicTuitionNgn.toLocaleString("en-NG")}
                    </span>
                  </div>
                  <div>
                    <h3 className="text-lg sm:text-xl font-bold text-[#212E61]">
                      Level {tier.tierNumber}: {tier.shortName}
                    </h3>
                    <p className="text-xs font-semibold text-[#667085] mt-0.5">
                      {rankLabel} &middot; {COURSE_PROGRAM_SUMMARY.weeksByTier[tier.tierId]}
                    </p>
                  </div>
                  <ul className="space-y-2 text-sm text-[#475569] leading-relaxed">
                    {highlights.map((item) => (
                      <li key={item} className="flex items-start gap-2">
                        <CheckCircle2 size={15} className="text-[#065F46] shrink-0 mt-1" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="pt-4 border-t border-[#E6EAF0] flex items-center justify-between gap-3">
                  <span className="text-xs text-[#667085]">
                    {tier.tierNumber === 4 ? "5 weekly subjects" : "4 weekly subjects"} inside portal
                  </span>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => scrollToAdmissions("register")}
                    className="rounded-xl text-xs font-bold"
                  >
                    Enroll for Level {tier.tierNumber}
                  </Button>
                </div>
              </div>
            ))}
          </div>

          <div className="rounded-2xl bg-[#EEF6F6] border border-[#A3C7CF] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-0.5">
              <p className="text-sm font-bold text-[#212E61]">
                Study Chapters &amp; Practice Checks Stay Inside Your Classroom
              </p>
              <p className="text-xs sm:text-sm text-[#475569]">
                For quality and privacy, full lesson notes, Skills Lab exercises, and exam questions unlock only after student sign-in and enrollment.
              </p>
            </div>
            <Button
              type="button"
              onClick={() => scrollToAdmissions("register")}
              className="rounded-xl text-xs font-bold whitespace-nowrap shrink-0"
            >
              Enroll Now
            </Button>
          </div>
        </div>
      </section>

      {/* 4. How Enrollment Works + Academic Oversight & Non-Medical Charter */}
      <section
        id="how-it-works"
        className="py-14 sm:py-18 px-4 sm:px-6 lg:px-8 bg-[#F7F8FA] border-b border-[#E6EAF0] scroll-mt-24"
      >
        <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
          {/* Left: 4 Editorial Steps */}
          <div className="lg:col-span-7 space-y-6">
            <div className="space-y-2">
              <p className="text-xs font-bold text-[#86602B] tracking-wide">
                Admissions &amp; Study Path
              </p>
              <h2 className="text-2xl sm:text-3xl font-bold text-[#212E61] tracking-tight">
                How VACS Schooling Works
              </h2>
              <p className="text-sm sm:text-base text-[#475569]">
                Clear steps for new students and current VACS staff advancing their caregiver rank.
              </p>
            </div>

            <div className="bg-white border border-[#E6EAF0] rounded-2xl divide-y divide-[#E6EAF0]">
              {[
                {
                  num: "01",
                  title: "Create Your Student Account",
                  body: "Register below using your legal name. That exact name prints on your certificates. Current VACS staff sign in with their staff username.",
                },
                {
                  num: "02",
                  title: "Pay Full Tuition (₦240,000) or One Level at a Time",
                  body: "Pay full ₦240,000 tuition online or start with Level 1 (₦35,000). Each exam checks that you passed the level before it.",
                },
                {
                  num: "03",
                  title: "Pick Your Daily Study Pace",
                  body: "Default pace is 1 chapter per day so you build steady habits. Switch anytime to 5 chapters per day (Fast Pace) or Unlimited Pace inside your Student Classroom.",
                },
                {
                  num: "04",
                  title: "Pass Exams & Earn Verified Certificates",
                  body: "Score 80%+ (85%+ for Level 4) to earn a verified Certificate ID. Practical shifts match your level — wellness checks and safe transfers begin at Level 2 (HCA).",
                },
              ].map((step) => (
                <div key={step.num} className="p-5 sm:p-6 flex items-start gap-4">
                  <span className="text-base font-mono font-bold text-[#86602B] shrink-0 pt-0.5 tabular-nums">
                    {step.num}.
                  </span>
                  <div className="space-y-1">
                    <h3 className="text-base font-bold text-[#212E61]">{step.title}</h3>
                    <p className="text-sm text-[#475569] leading-relaxed">{step.body}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Right: Academic Oversight & Non-Medical Care Charter */}
          <div className="lg:col-span-5 space-y-5">
            <div className="bg-white border border-[#E6EAF0] rounded-2xl p-6 sm:p-7 space-y-5">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#EEF6F6] text-[#212E61] flex items-center justify-center shrink-0">
                  <Users size={20} />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-[#212E61]">
                    RN Faculty Oversight
                  </h3>
                  <p className="text-xs text-[#667085] mt-0.5">
                    Guided by Nurse Eunice &amp; VACS Supervising RNs
                  </p>
                </div>
              </div>

              <p className="text-sm text-[#475569] leading-relaxed">
                Every lesson, safe transfer standard, wellness check, and Level 4 sign-off is reviewed by VACS Registered Nurses to protect clients across Nigeria.
              </p>

              <div className="pt-4 border-t border-[#E6EAF0] space-y-2.5">
                <div className="flex items-start gap-2.5">
                  <ShieldCheck size={17} className="text-[#065F46] shrink-0 mt-0.5" />
                  <p className="text-xs font-bold text-[#212E61]">
                    Non-Medical Training Scope Charter
                  </p>
                </div>
                <p className="text-xs text-[#475569] leading-relaxed">
                  Level 1 (PCA) teaches warm companionship, meal reheating, hydration reminders, and light home help. Personal hygiene, safe transfers, and daily wellness checks (Temp, BP, HR, SpO2) begin at Level 2 (HCA) and above. Caregivers never diagnose illness, prescribe drugs, or give injections.
                </p>
              </div>

              <div className="pt-4 border-t border-[#E6EAF0] space-y-2.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[#667085]">Admissions Helpline</span>
                  <a
                    href="tel:+2348062146613"
                    className="inline-flex items-center gap-1.5 font-bold text-[#212E61] hover:text-[#86602B] tabular-nums"
                  >
                    <Phone size={13} />
                    <span>0806 214 6613</span>
                  </a>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[#667085]">Employer &amp; Family Lookup</span>
                  <Link
                    to="/verify-certificate"
                    className="font-bold text-[#212E61] hover:underline"
                  >
                    Verify Certificate ID
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 5. Student & Staff Admissions Desk */}
      <section
        id="admissions-desk"
        className="py-14 sm:py-18 px-4 sm:px-6 lg:px-8 bg-white scroll-mt-24"
      >
        <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">
          {/* Left Zone: Tuition Schedule Summary & Portal Routing */}
          <div className="lg:col-span-5 space-y-6">
            <div className="space-y-2">
              <p className="text-xs font-bold text-[#86602B] tracking-wide">
                Student Admissions Desk
              </p>
              <h2 className="text-2xl sm:text-3xl font-bold text-[#212E61] tracking-tight">
                Enroll or Sign In to Your Classroom
              </h2>
              <p className="text-sm text-[#475569] leading-relaxed">
                Create your free student account to view your Level 1 study dashboard, or sign in with your existing student email or VACS staff username.
              </p>
            </div>

            <div className="bg-[#FAFBFD] border border-[#E6EAF0] rounded-2xl divide-y divide-[#E6EAF0]">
              <div className="p-4 bg-[#212E61] text-white flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <p className="text-sm font-bold">Full 4-Level Tuition (All 4 Levels)</p>
                  <p className="text-xs text-white/80 mt-0.5">
                    Includes 1 Chapter/Day (Default), 5 Chapters/Day, or Unlimited Pace
                  </p>
                </div>
                <div className="text-right shrink-0 tabular-nums">
                  <p className="text-base font-extrabold text-[#CEA663]">
                    ₦{COURSE_PROGRAM_SUMMARY.tuitionTotalNgn.toLocaleString("en-NG")}
                  </p>
                  <p className="text-[11px] text-white/80">Full Fee</p>
                </div>
              </div>
              {ACADEMY_TIERS.map((tier) => (
                <div
                  key={tier.tierId}
                  className="p-4 flex items-center justify-between gap-4"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-[#212E61]">
                      Level {tier.tierNumber} · {tier.shortName}
                    </p>
                    <p className="text-xs text-[#667085] mt-0.5 tabular-nums">
                      {COURSE_PROGRAM_SUMMARY.weeksByTier[tier.tierId]} ·{" "}
                      {tier.tierNumber === 4 ? "5 subjects" : "4 subjects"} · Pass {tier.passMarkPct}%
                    </p>
                  </div>
                  <div className="text-right shrink-0 tabular-nums">
                    <p className="text-sm font-bold text-[#212E61]">
                      ₦{tier.publicTuitionNgn.toLocaleString("en-NG")}
                    </p>
                    <p className="text-[11px] font-medium text-[#667085]">Level Fee</p>
                  </div>
                </div>
              ))}
            </div>

            <p className="text-xs text-[#667085] leading-relaxed">
              Are you a VACS Caregiver or RN Supervisor? Choose <strong className="text-[#212E61]">Staff &amp; Student Sign In</strong> and enter your staff username (no separate Google Sign-In required).
            </p>
          </div>

          {/* Right Zone: Email + Password Enrollment / Sign-In Card */}
          <div className="lg:col-span-7">
            <div className="bg-white border border-[#E6EAF0] rounded-2xl p-6 sm:p-8 shadow-sm space-y-5">
              {/* Segmented Toggle */}
              <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0]">
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode("register");
                    setError("");
                  }}
                  className={`h-11 rounded-lg text-xs sm:text-sm font-bold transition-colors cursor-pointer whitespace-nowrap ${
                    authMode === "register"
                      ? "bg-[#212E61] text-white"
                      : "text-[#667085] hover:text-[#212E61]"
                  }`}
                >
                  New Student Sign Up
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode("login");
                    setError("");
                  }}
                  className={`h-11 rounded-lg text-xs sm:text-sm font-bold transition-colors cursor-pointer whitespace-nowrap ${
                    authMode === "login"
                      ? "bg-[#212E61] text-white"
                      : "text-[#667085] hover:text-[#212E61]"
                  }`}
                >
                  Staff &amp; Student Sign In
                </button>
              </div>

              {auth.currentUser && user?.needsProfile && (
                <div className="p-4 rounded-xl bg-[#EEF6F6] border border-[#A3C7CF] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-[#212E61]">
                      Signed in as {auth.currentUser.email}
                    </p>
                    <p className="text-xs text-[#475569] mt-0.5">
                      Click Finish Setup to open your Student Dashboard right away.
                    </p>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    disabled={loading}
                    onClick={handleCompleteStudentSetup}
                    className="rounded-xl shrink-0"
                  >
                    {loading ? "Opening..." : "Finish Setup & Enter"}
                  </Button>
                </div>
              )}

              {error && (
                <div className="bg-[#FEE2E2] border border-[#FECACA] text-[#991B1B] text-xs font-semibold p-4 rounded-xl flex items-start gap-2.5">
                  <ShieldAlert size={16} className="shrink-0 mt-0.5" />
                  <span className="leading-relaxed">{error}</span>
                </div>
              )}

              {resetSent && (
                <div className="bg-[#D1FAE5] border border-[#A7F3D0] text-[#065F46] text-xs font-semibold p-4 rounded-xl flex items-center gap-2">
                  <CheckCircle2 size={16} className="shrink-0" />
                  <span>Password reset link sent to your email.</span>
                </div>
              )}

              {authMode === "register" ? (
                <form onSubmit={handlePublicRegister} className="space-y-4">
                  <div className="space-y-1">
                    <h3 className="text-lg font-bold text-[#212E61]">
                      Student Enrollment Application
                    </h3>
                    <p className="text-xs text-[#667085]">
                      Register your student profile to open the VACS classroom. Already enrolled or a VACS staff member? Switch to Sign In above.
                    </p>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#667085] mb-1.5">
                      VACS Staff ID (Optional — only if you already work at VACS)
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. VACS-EMP-2026-000001"
                      value={staffIdInput}
                      onChange={(e) => setStaffIdInput(e.target.value)}
                      className="w-full h-11 px-4 bg-[#F7F8FA] rounded-xl border border-[#E6EAF0] focus:border-[#212E61] focus:bg-white text-[#263044] text-sm font-mono uppercase outline-none"
                    />
                    {checkingExisting && (
                      <p className="text-[11px] text-[#667085] mt-1">Checking VACS records...</p>
                    )}
                    {existingMatch?.found && (
                      <div className="mt-2 p-3 rounded-xl bg-[#ECFDF5] border border-[#6EE7B7] text-xs text-[#065F46] space-y-1">
                        <p className="font-bold">
                          {existingMatch.isExistingStaff
                            ? "Existing VACS Staff Account Found (Free Access Preserved)"
                            : "Existing Academy Account Found"}
                        </p>
                        <p>
                          {existingMatch.fullName ? `${existingMatch.fullName} · ` : ""}
                          {existingMatch.staffId ? `${existingMatch.staffId} · ` : ""}
                          {existingMatch.rank ? `Rank: ${existingMatch.rank}` : ""}
                        </p>
                        <button
                          type="button"
                          onClick={() => {
                            if (existingMatch.email) setEmailInput(existingMatch.email);
                            setAuthMode("login");
                            setError("");
                          }}
                          className="font-bold underline text-[#212E61] cursor-pointer"
                        >
                          Switch to Staff &amp; Student Sign In
                        </button>
                      </div>
                    )}
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#667085] mb-1.5">
                      Full Name (for Official Certificate)
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Chidinma Okafor"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      className="w-full h-12 px-4 bg-[#F7F8FA] rounded-xl border border-[#E6EAF0] focus:border-[#212E61] focus:bg-white text-[#263044] text-sm font-medium outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#667085] mb-1.5">
                      Unique Username *
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. chidinma_care"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      className="w-full h-11 px-4 bg-[#F7F8FA] rounded-xl border border-[#E6EAF0] focus:border-[#212E61] focus:bg-white text-[#263044] text-sm font-mono lowercase outline-none"
                    />
                    <p className="text-[11px] text-[#667085] mt-1">
                      3–20 lowercase letters, numbers, or underscores. Must be unique across VACS.
                    </p>
                    {usernameStatus.state === "checking" && (
                      <p className="text-xs text-[#667085] mt-1">Checking username availability...</p>
                    )}
                    {usernameStatus.state === "available" && (
                      <p className="text-xs font-semibold text-[#065F46] mt-1">{usernameStatus.message}</p>
                    )}
                    {(usernameStatus.state === "taken" || usernameStatus.state === "invalid") && (
                      <p className="text-xs font-semibold text-[#991B1B] mt-1">{usernameStatus.message}</p>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-[#667085] mb-1.5">
                        Email Address
                      </label>
                      <input
                        type="email"
                        required
                        autoComplete="email"
                        placeholder="you@example.com"
                        value={emailInput}
                        onChange={(e) => setEmailInput(e.target.value)}
                        className="w-full h-12 px-4 bg-[#F7F8FA] rounded-xl border border-[#E6EAF0] focus:border-[#212E61] focus:bg-white text-[#263044] text-sm font-medium outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#667085] mb-1.5">
                        Phone Number
                      </label>
                      <input
                        type="tel"
                        placeholder="0803 000 0000"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        className="w-full h-12 px-4 bg-[#F7F8FA] rounded-xl border border-[#E6EAF0] focus:border-[#212E61] focus:bg-white text-[#263044] text-sm font-medium outline-none"
                      />
                    </div>
                  </div>

                  <NigeriaLocationSelector
                    compact
                    value={stateLga}
                    onChange={setStateLga}
                    onHubSuggest={setBranchId}
                    label="Region, State & Area (LGA)"
                  />

                  <div>
                    <label className="block text-xs font-semibold text-[#667085] mb-1.5">
                      Password
                    </label>
                    <div className="relative">
                      <input
                        type={showPassword ? "text" : "password"}
                        required
                        minLength={6}
                        autoComplete="new-password"
                        placeholder="At least 6 characters"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        className="w-full h-12 pl-4 pr-12 bg-[#F7F8FA] rounded-xl border border-[#E6EAF0] focus:border-[#212E61] focus:bg-white text-[#263044] text-sm font-medium outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        aria-label={showPassword ? "Hide password" : "Show password"}
                        className="absolute right-1 top-1/2 -translate-y-1/2 w-10 h-10 flex items-center justify-center rounded-lg text-[#667085] hover:text-[#212E61] cursor-pointer"
                      >
                        {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#667085] mb-1.5">
                      Confirm Password
                    </label>
                    <input
                      type={showPassword ? "text" : "password"}
                      required
                      minLength={6}
                      autoComplete="new-password"
                      placeholder="Type your password again"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      className="w-full h-12 px-4 bg-[#F7F8FA] rounded-xl border border-[#E6EAF0] focus:border-[#212E61] focus:bg-white text-[#263044] text-sm font-medium outline-none"
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between gap-2 mb-1.5">
                      <label
                        htmlFor="academy-referral-code"
                        className="text-xs font-semibold text-[#667085] flex items-center gap-1.5"
                      >
                        <Gift size={13} className="text-[#86602B]" />
                        <span>Referral Code / Username (Optional)</span>
                      </label>
                      {referralStatus.state === "valid" && (
                        <span className="text-xs font-bold text-[#065F46]">
                          5% Tuition Discount Active
                        </span>
                      )}
                    </div>
                    <input
                      id="academy-referral-code"
                      type="text"
                      placeholder="e.g. adaeze or vacs-cg-4821"
                      value={referralCode}
                      onChange={(e) => setReferralCode(e.target.value)}
                      className="w-full h-11 px-4 bg-[#F7F8FA] rounded-xl border border-[#E6EAF0] focus:border-[#212E61] focus:bg-white text-[#263044] text-sm font-medium outline-none"
                    />
                    {referralStatus.state === "checking" && (
                      <p className="text-xs text-[#667085] mt-1">Checking referral username...</p>
                    )}
                    {referralStatus.state === "valid" && (
                      <p className="text-xs font-semibold text-[#065F46] mt-1">
                        {referralStatus.message}
                      </p>
                    )}
                    {referralStatus.state === "invalid" && (
                      <p className="text-xs font-semibold text-[#B45309] mt-1">
                        {referralStatus.message}
                      </p>
                    )}
                  </div>

                  <Button
                    type="submit"
                    disabled={loading}
                    className="w-full h-12 rounded-xl text-sm font-bold gap-2 whitespace-nowrap"
                  >
                    <span>{loading ? "Creating Student Account..." : "Submit & Enter Classroom"}</span>
                    <ArrowRight size={16} />
                  </Button>
                </form>
              ) : (
                <form onSubmit={handleSignIn} className="space-y-4">
                  <div className="space-y-1">
                    <h3 className="text-lg font-bold text-[#212E61]">
                      Student &amp; Staff Classroom Login
                    </h3>
                    <p className="text-xs text-[#667085]">
                      Enter your student email or VACS staff username (such as amaka.okafor or rn.chidinma).
                    </p>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#667085] mb-1.5">
                      Email or Staff Username
                    </label>
                    <input
                      type="text"
                      required
                      autoComplete="username"
                      placeholder="e.g. you@example.com or amaka.okafor"
                      value={emailInput}
                      onChange={(e) => setEmailInput(e.target.value)}
                      className="w-full h-12 px-4 bg-[#F7F8FA] rounded-xl border border-[#E6EAF0] focus:border-[#212E61] focus:bg-white text-[#263044] text-sm font-medium outline-none"
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="block text-xs font-semibold text-[#667085]">
                        Password
                      </label>
                      <button
                        type="button"
                        onClick={handlePasswordReset}
                        disabled={resetLoading}
                        className="text-xs font-semibold text-[#212E61] hover:text-[#86602B] hover:underline cursor-pointer"
                      >
                        {resetLoading ? "Sending..." : "Forgot password?"}
                      </button>
                    </div>
                    <div className="relative">
                      <input
                        type={showPassword ? "text" : "password"}
                        required
                        autoComplete="current-password"
                        placeholder="Enter your password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        className="w-full h-12 pl-4 pr-12 bg-[#F7F8FA] rounded-xl border border-[#E6EAF0] focus:border-[#212E61] focus:bg-white text-[#263044] text-sm font-medium outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        aria-label={showPassword ? "Hide password" : "Show password"}
                        className="absolute right-1 top-1/2 -translate-y-1/2 w-10 h-10 flex items-center justify-center rounded-lg text-[#667085] hover:text-[#212E61] cursor-pointer"
                      >
                        {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                      </button>
                    </div>
                  </div>

                  <Button
                    type="submit"
                    disabled={loading}
                    className="w-full h-12 rounded-xl text-sm font-bold gap-2 whitespace-nowrap"
                  >
                    <span>{loading ? "Signing In..." : "Enter Classroom"}</span>
                    <ArrowRight size={16} />
                  </Button>
                </form>
              )}
            </div>
          </div>
        </div>
      </section>
    </MainLayout>
  );
}
