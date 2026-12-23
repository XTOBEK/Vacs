import React, { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import {
  ArrowLeft,
  ArrowRight,
  AtSign,
  CheckCircle2,
  Gift,
  GraduationCap,
  HeartHandshake,
  ShieldAlert,
  ShieldCheck,
  Eye,
  EyeOff,
} from "lucide-react";
import { createUserWithEmailAndPassword, updateProfile } from "firebase/auth";
import MainLayout from "../../components/layout/MainLayout";
import { SEOHead } from "../../components/SEOHead";
import { Button } from "../../components/ui/Button";
import Logo from "../../components/ui/Logo";
import { auth } from "../../lib/firebase";
import { isValidEmailFormat } from "../../lib/autoUsers";
import {
  getStoredReferralAttribution,
  isGenericPlaceholderIdentifier,
  setStoredReferralAttribution,
  validateUsernameFormat,
} from "../../lib/referralEngine";
import {
  checkUsernameAvailabilityDual,
  completeAtomicUserIdentitySetup,
  resolveReferralCodeOrUsername,
} from "../../lib/identityClient";
import { loadOrCreateCertRecord } from "../../lib/academyClientStore";

interface SignupPageProps {
  currentUser?: any;
  onIdentityUpdated?: (patch: { username: string; usernameKey: string; referralCode: string }) => void;
}

export default function SignupPage({ currentUser, onIdentityUpdated }: SignupPageProps) {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const isUsernameSetupMode = Boolean(
    auth.currentUser &&
      currentUser &&
      (searchParams.get("setup") === "username" ||
        currentUser.usernameSetupRequired ||
        !currentUser.usernameKey)
  );

  const [accountRole, setAccountRole] = useState<"CLIENT" | "ACADEMY_STUDENT">(
    searchParams.get("role")?.toUpperCase() === "ACADEMY_STUDENT" ? "ACADEMY_STUDENT" : "CLIENT"
  );
  const [fullName, setFullName] = useState("");
  const [username, setUsername] = useState("");
  const [usernameCheck, setUsernameCheck] = useState<{
    state: "idle" | "checking" | "available" | "taken" | "invalid";
    message?: string;
    normalized?: string;
  }>({ state: "idle" });

  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const [referralInput, setReferralInput] = useState("");
  const [referralLookup, setReferralLookup] = useState<{
    state: "idle" | "checking" | "valid" | "invalid";
    message?: string;
    referrerUid?: string;
    referralCode?: string;
    username?: string;
  }>({ state: "idle" });

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  // Pre-fill referral code from URL ?ref= or 30-day stored attribution
  useEffect(() => {
    const paramRef = String(searchParams.get("ref") || "").trim();
    const stored = getStoredReferralAttribution();
    const initialRef =
      paramRef && !isGenericPlaceholderIdentifier(paramRef)
        ? paramRef
        : stored?.code || stored?.handle || "";
    if (initialRef) {
      setReferralInput(initialRef);
      setStoredReferralAttribution(initialRef);
    }
  }, [searchParams]);

  // Live debounced username availability check
  useEffect(() => {
    const raw = username.trim();
    if (!raw) {
      setUsernameCheck({ state: "idle" });
      return;
    }
    const fmt = validateUsernameFormat(raw);
    if (!fmt.valid) {
      setUsernameCheck({
        state: "invalid",
        normalized: fmt.normalized,
        message: fmt.error,
      });
      return;
    }

    let active = true;
    setUsernameCheck({ state: "checking", normalized: fmt.normalized });
    const timer = window.setTimeout(async () => {
      const res = await checkUsernameAvailabilityDual(
        fmt.normalized,
        auth.currentUser?.uid || undefined
      );
      if (!active) return;
      setUsernameCheck({
        state: res.available ? "available" : "taken",
        normalized: res.normalized,
        message: res.message,
      });
    }, 280);

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [username]);

  // Live debounced referral code validation
  useEffect(() => {
    const raw = referralInput.trim();
    if (!raw) {
      setReferralLookup({ state: "idle" });
      return;
    }
    if (isGenericPlaceholderIdentifier(raw)) {
      setReferralLookup({
        state: "invalid",
        message: "Generic names cannot be used as referral codes. Enter a member code like VACS-J8K4P2.",
      });
      return;
    }

    let active = true;
    setReferralLookup({ state: "checking" });
    const timer = window.setTimeout(async () => {
      const res = await resolveReferralCodeOrUsername(raw, false);
      if (!active) return;
      if (res.valid && res.referrerUid) {
        setReferralLookup({
          state: "valid",
          referrerUid: res.referrerUid,
          referralCode: res.referralCode,
          username: res.username,
          message: `Verified invite (${res.referralCode || `@${res.username}`}) · 5% discount ready.`,
        });
      } else {
        setReferralLookup({
          state: "invalid",
          message: res.error || "Referral code not found. Double-check or leave blank.",
        });
      }
    }, 300);

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [referralInput]);

  const handleCompleteExistingUserUsername = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    const activeUser = auth.currentUser;
    if (!activeUser) return;

    const fmt = validateUsernameFormat(username);
    if (!fmt.valid) {
      setError(fmt.error || "Please choose a valid username.");
      return;
    }

    setSubmitting(true);
    try {
      const idToken = await activeUser.getIdToken().catch(() => null);
      const saved = await completeAtomicUserIdentitySetup({
        uid: activeUser.uid,
        email: currentUser?.email || activeUser.email || "",
        fullName: currentUser?.fullName || activeUser.displayName || "VACS Member",
        role: currentUser?.role || "CLIENT",
        usernameInput: fmt.normalized,
        referralCodeInput: referralInput.trim() || undefined,
        idToken,
      });

      onIdentityUpdated?.({
        username: saved.username,
        usernameKey: saved.usernameKey,
        referralCode: saved.referralCode,
      });

      const roleUpper = String(currentUser?.role || "CLIENT").toUpperCase();
      if (roleUpper === "ACADEMY_STUDENT") navigate("/portal/student", { replace: true });
      else if (roleUpper === "CAREGIVER") navigate("/portal/caregiver", { replace: true });
      else if (roleUpper === "CLIENT") navigate("/portal/client", { replace: true });
      else navigate("/dashboard/referrals", { replace: true });
    } catch (err: any) {
      setError(err?.message || "Could not reserve that username. Please try another.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleFreshSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    const cleanName = fullName.trim().slice(0, 120);
    const cleanEmail = email.trim().toLowerCase();
    const cleanPhone = phone.trim().slice(0, 40);
    const fmt = validateUsernameFormat(username);

    if (cleanName.length < 2) {
      setError("Please enter your full name.");
      return;
    }
    if (!fmt.valid) {
      setError(fmt.error || "Please enter a valid unique username.");
      return;
    }
    if (usernameCheck.state === "taken") {
      setError(usernameCheck.message || `@${fmt.normalized} is already taken.`);
      return;
    }
    if (!isValidEmailFormat(cleanEmail)) {
      setError("Please enter a valid email address.");
      return;
    }
    if (password.length < 6) {
      setError("Password must be at least 6 characters.");
      return;
    }
    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }
    if (referralInput.trim() && referralLookup.state === "invalid") {
      setError(referralLookup.message || "Please enter a valid referral code or leave it empty.");
      return;
    }

    setSubmitting(true);
    let createdAuthUser: any = null;
    try {
      const avail = await checkUsernameAvailabilityDual(fmt.normalized);
      if (!avail.available) {
        setError(avail.message);
        setSubmitting(false);
        return;
      }

      const cred = await createUserWithEmailAndPassword(auth, cleanEmail, password);
      createdAuthUser = cred.user;
      await updateProfile(cred.user, { displayName: cleanName }).catch(() => {});
      const idToken = await cred.user.getIdToken().catch(() => null);

      await completeAtomicUserIdentitySetup({
        uid: cred.user.uid,
        email: cleanEmail,
        fullName: cleanName,
        role: accountRole,
        usernameInput: fmt.normalized,
        referralCodeInput: referralInput.trim() || undefined,
        programType: accountRole === "ACADEMY_STUDENT" ? "ACADEMY" : "HOME_CARE",
        profilePatch: {
          phone: cleanPhone || "",
          status: accountRole === "ACADEMY_STUDENT" ? "ACTIVE" : "active",
          userType: "PUBLIC",
          ...(accountRole === "CLIENT" ? { subRole: "FAMILY_CARE_MANAGER" } : {}),
        },
        idToken,
      });

      if (accountRole === "ACADEMY_STUDENT") {
        await loadOrCreateCertRecord(cred.user.uid, {
          name: cleanName,
          userType: "PUBLIC",
        }).catch(() => {});
        fetch(
          `/api/academy/curriculum/${encodeURIComponent(cred.user.uid)}?name=${encodeURIComponent(cleanName)}&userType=PUBLIC&email=${encodeURIComponent(cleanEmail)}`
        ).catch(() => {});
        navigate("/portal/student", { replace: true });
      } else {
        if (idToken) {
          fetch("/api/client/welcome", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${idToken}`,
            },
            body: JSON.stringify({
              email: cleanEmail,
              fullName: cleanName,
              accountType: "FAMILY_CARE_MANAGER",
            }),
          }).catch(() => {});
        }
        navigate("/portal/client", { replace: true });
      }
    } catch (err: any) {
      // Roll back newly created Firebase Auth account if atomic Firestore identity reservation failed
      if (createdAuthUser) {
        await createdAuthUser.delete().catch(() => {});
      }
      if (err?.code === "auth/email-already-in-use") {
        setError("An account already exists for this email. Please sign in instead.");
      } else {
        setError(err?.message || "Could not complete your registration. Please try again.");
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <MainLayout>
      <SEOHead
        title="Create VACS Account | Visiting Angels Caregivers Solutions"
        description="Sign up for VACS Home Care or VACS Training Academy with your unique member username and permanent referral code."
      />
      <div className="min-h-[calc(100dvh-64px)] bg-[#F7F8FA] pt-20 sm:pt-24 lg:pt-28 pb-16 px-4 sm:px-6 flex items-center justify-center font-sans text-[#263044]">
        <div className="w-full max-w-lg space-y-6">
          <div className="text-center space-y-3">
            <Link
              to="/"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold text-[#667085] hover:text-[#212E61] hover:bg-white transition-colors"
            >
              <ArrowLeft size={15} />
              <span>Back to Home</span>
            </Link>
            <div className="flex justify-center">
              <Logo size="lg" />
            </div>
            <div className="space-y-1">
              <h1 className="text-2xl sm:text-[28px] font-bold text-[#212E61] tracking-tight">
                {isUsernameSetupMode ? "Choose Your Unique Username" : "Create Your VACS Account"}
              </h1>
              <p className="text-sm font-medium text-[#667085]">
                {isUsernameSetupMode
                  ? "Pick your personal VACS username to unlock your individual referral link and portal identity."
                  : "Join VACS with a unique username and receive your permanent referral code automatically."}
              </p>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-[#E6EAF0] shadow-sm p-6 sm:p-8 space-y-5">
            {error && (
              <div className="bg-[#FEE2E2] border border-[#FECACA] text-[#991B1B] text-xs font-semibold p-4 rounded-xl flex items-start gap-2.5">
                <ShieldAlert size={18} className="shrink-0 mt-0.5" />
                <span className="leading-relaxed">{error}</span>
              </div>
            )}

            {isUsernameSetupMode ? (
              <form onSubmit={handleCompleteExistingUserUsername} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-[#667085] mb-1.5">
                    Unique Username *
                  </label>
                  <div className="relative">
                    <AtSign size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#667085]" />
                    <input
                      type="text"
                      required
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      placeholder="e.g. john_care"
                      className="w-full h-12 pl-9 pr-4 bg-[#F7F8FA] rounded-xl border border-[#E6EAF0] focus:border-[#212E61] focus:bg-white text-sm font-mono lowercase outline-none"
                    />
                  </div>
                  <p className="text-[11px] text-[#667085] mt-1">
                    3–20 lowercase letters, numbers, or underscores. Must be unique across VACS.
                  </p>
                  {usernameCheck.state === "checking" && (
                    <p className="text-xs text-[#667085] mt-1">Checking username availability...</p>
                  )}
                  {usernameCheck.state === "available" && (
                    <p className="text-xs font-semibold text-[#065F46] mt-1 flex items-center gap-1.5">
                      <CheckCircle2 size={14} /> {usernameCheck.message}
                    </p>
                  )}
                  {(usernameCheck.state === "taken" || usernameCheck.state === "invalid") && (
                    <p className="text-xs font-semibold text-[#991B1B] mt-1">{usernameCheck.message}</p>
                  )}
                </div>

                <Button
                  type="submit"
                  disabled={submitting || usernameCheck.state === "taken" || usernameCheck.state === "invalid"}
                  className="w-full h-12 rounded-xl text-sm font-bold gap-2"
                >
                  <span>{submitting ? "Saving Identity..." : "Save Username & Continue"}</span>
                  <ArrowRight size={16} />
                </Button>
              </form>
            ) : (
              <form onSubmit={handleFreshSignup} className="space-y-4">
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setAccountRole("CLIENT")}
                    className={`p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                      accountRole === "CLIENT"
                        ? "bg-[#212E61] text-white border-[#212E61]"
                        : "bg-[#F7F8FA] text-[#263044] border-[#E6EAF0]"
                    }`}
                  >
                    <div className="flex items-center gap-2 font-bold text-xs sm:text-sm">
                      <HeartHandshake size={16} />
                      <span>Family / Client</span>
                    </div>
                    <p className={`text-[11px] mt-1 ${accountRole === "CLIENT" ? "text-white/80" : "text-[#667085]"}`}>
                      Home care management
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => setAccountRole("ACADEMY_STUDENT")}
                    className={`p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                      accountRole === "ACADEMY_STUDENT"
                        ? "bg-[#212E61] text-white border-[#212E61]"
                        : "bg-[#F7F8FA] text-[#263044] border-[#E6EAF0]"
                    }`}
                  >
                    <div className="flex items-center gap-2 font-bold text-xs sm:text-sm">
                      <GraduationCap size={16} />
                      <span>Academy Student</span>
                    </div>
                    <p className={`text-[11px] mt-1 ${accountRole === "ACADEMY_STUDENT" ? "text-white/80" : "text-[#667085]"}`}>
                      Caregiver certification
                    </p>
                  </button>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#667085] mb-1">Full Name *</label>
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="e.g. John Okonkwo"
                    className="w-full h-11 px-3.5 bg-[#F7F8FA] rounded-xl border border-[#E6EAF0] focus:border-[#212E61] focus:bg-white text-sm outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#667085] mb-1">
                    Choose a Unique Username *
                  </label>
                  <div className="relative">
                    <AtSign size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#667085]" />
                    <input
                      type="text"
                      required
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      placeholder="e.g. john_care"
                      className="w-full h-11 pl-9 pr-3.5 bg-[#F7F8FA] rounded-xl border border-[#E6EAF0] focus:border-[#212E61] focus:bg-white text-sm font-mono lowercase outline-none"
                    />
                  </div>
                  <p className="text-[11px] text-[#667085] mt-1">
                    3–20 lowercase letters, numbers, or underscores. You will also get your own VACS referral code automatically.
                  </p>
                  {usernameCheck.state === "checking" && (
                    <p className="text-xs text-[#667085] mt-1">Checking availability...</p>
                  )}
                  {usernameCheck.state === "available" && (
                    <p className="text-xs font-semibold text-[#065F46] mt-1 flex items-center gap-1.5">
                      <CheckCircle2 size={14} /> {usernameCheck.message}
                    </p>
                  )}
                  {(usernameCheck.state === "taken" || usernameCheck.state === "invalid") && (
                    <p className="text-xs font-semibold text-[#991B1B] mt-1">{usernameCheck.message}</p>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-[#667085] mb-1">Email Address *</label>
                    <input
                      type="email"
                      required
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="w-full h-11 px-3.5 bg-[#F7F8FA] rounded-xl border border-[#E6EAF0] focus:border-[#212E61] focus:bg-white text-sm outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#667085] mb-1">Phone Number</label>
                    <input
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="+234 800 000 0000"
                      className="w-full h-11 px-3.5 bg-[#F7F8FA] rounded-xl border border-[#E6EAF0] focus:border-[#212E61] focus:bg-white text-sm outline-none"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-[#667085] mb-1">Password *</label>
                    <div className="relative">
                      <input
                        type={showPassword ? "text" : "password"}
                        required
                        minLength={6}
                        autoComplete="new-password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Min 6 characters"
                        className="w-full h-11 pl-3.5 pr-10 bg-[#F7F8FA] rounded-xl border border-[#E6EAF0] focus:border-[#212E61] focus:bg-white text-sm outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        className="absolute right-1.5 top-1/2 -translate-y-1/2 w-8 h-8 flex items-center justify-center text-[#667085] cursor-pointer"
                        aria-label={showPassword ? "Hide password" : "Show password"}
                      >
                        {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                      </button>
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#667085] mb-1">Confirm Password *</label>
                    <input
                      type={showPassword ? "text" : "password"}
                      required
                      minLength={6}
                      autoComplete="new-password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Retype password"
                      className="w-full h-11 px-3.5 bg-[#F7F8FA] rounded-xl border border-[#E6EAF0] focus:border-[#212E61] focus:bg-white text-sm outline-none"
                    />
                  </div>
                </div>

                <div className="p-3.5 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] space-y-1.5">
                  <label className="text-xs font-semibold text-[#667085] flex items-center gap-1.5">
                    <Gift size={14} className="text-[#86602B]" />
                    <span>Referral Code (Optional)</span>
                  </label>
                  <input
                    type="text"
                    value={referralInput}
                    onChange={(e) => setReferralInput(e.target.value)}
                    placeholder="e.g. VACS-J8K4P2 or member username"
                    className="w-full h-10 px-3 bg-white rounded-lg border border-[#E6EAF0] focus:border-[#212E61] text-sm font-mono outline-none"
                  />
                  {referralLookup.state === "checking" && (
                    <p className="text-[11px] text-[#667085]">Validating referral code...</p>
                  )}
                  {referralLookup.state === "valid" && (
                    <p className="text-[11px] font-semibold text-[#065F46] flex items-center gap-1">
                      <ShieldCheck size={13} /> {referralLookup.message}
                    </p>
                  )}
                  {referralLookup.state === "invalid" && (
                    <p className="text-[11px] font-semibold text-[#B45309]">{referralLookup.message}</p>
                  )}
                </div>

                <Button
                  type="submit"
                  disabled={submitting || usernameCheck.state === "taken" || usernameCheck.state === "invalid"}
                  className="w-full h-12 rounded-xl text-sm font-bold gap-2"
                >
                  <span>{submitting ? "Creating Your Account..." : "Create Account"}</span>
                  <ArrowRight size={16} />
                </Button>
              </form>
            )}

            <div className="pt-4 border-t border-[#E6EAF0] text-center text-xs text-[#667085]">
              Already have a VACS account?{" "}
              <Link to="/portals" className="text-[#212E61] font-semibold hover:underline">
                Sign In to Your Portal
              </Link>
            </div>
          </div>
        </div>
      </div>
    </MainLayout>
  );
}
