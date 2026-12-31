import React, { useState } from "react";
import { useNavigate, Link, useSearchParams } from "react-router-dom";
import { Button } from "../../components/ui/Button";
import { ArrowLeft, ShieldAlert, Eye, EyeOff, Lock, Clock } from "lucide-react";
import { auth, db, handleFirestoreError, OperationType } from "../../lib/firebase";
import {
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
} from "firebase/auth";
import { doc, getDoc, setDoc, addDoc, collection } from "firebase/firestore";
import { AUTO_USERS, isValidEmailFormat } from "../../lib/autoUsers";
import { resolveLoginEmail } from "../../lib/usernameResolver";
import { resolveAndSyncApprovedStaffOnSignIn } from "../../lib/staffProfileResolver";
import { loadOrCreateCertRecord } from "../../lib/academyClientStore";
import {
  checkUsernameAvailabilityDual,
  completeAtomicUserIdentitySetup,
} from "../../lib/identityClient";
import {
  getStoredReferralAttribution,
  validateUsernameFormat,
} from "../../lib/referralEngine";
import Logo from "../../components/ui/Logo";
import MainLayout from "../../components/layout/MainLayout";

interface LoginPageProps {
  adminOnly?: boolean;
  staffOnly?: boolean;
  allowedRole?: string | string[] | null;
  portalSlug?: "staff" | "caregiver" | "rn-supervisor" | "hr" | "client" | "student" | "creator" | null;
  currentUser?: any;
}

const PORTAL_META: Record<
  string,
  { heading: string; subheading: string; badge: string; path: string }
> = {
  staff: {
    heading: "Staff Login",
    subheading: "Sign in once to open your Caregiver, RN Supervisor, HR Manager, Coordinator, or Super Admin dashboard",
    badge: "VACS Staff Access",
    path: "/staff-login",
  },
  caregiver: {
    heading: "Caregiver Portal (PCA, HCA & SCA)",
    subheading: "Enter your Caregiver username or email and password",
    badge: "Locked to Caregivers Only",
    path: "/login/caregiver",
  },
  "rn-supervisor": {
    heading: "RN Supervisor Portal",
    subheading: "Enter your Registered Nurse Supervisor credentials",
    badge: "Locked to RN Supervisors Only",
    path: "/login/rn-supervisor",
  },
  hr: {
    heading: "HR & Compliance Portal",
    subheading: "Enter your HR Manager username or email to manage staff eligibility, rest gaps & split shifts",
    badge: "Locked to HR Managers Only",
    path: "/login/hr",
  },
  client: {
    heading: "Client & Family Portal",
    subheading: "Sign in to view home care updates and invoices",
    badge: "Client & Family Access Only",
    path: "/client-login",
  },
  student: {
    heading: "E-Academy Student Portal",
    subheading: "Sign in to open your lessons, skills lab, exams, and certificates",
    badge: "Academy Student Access",
    path: "/login/student",
  },
  creator: {
    heading: "Content Creator Portal",
    subheading: "View-only dashboard for E-Academy cohort metrics, commission statements, and brand kit",
    badge: "Content Creator Partners Only",
    path: "/login/creator",
  },
};

function getDashboardRouteForRole(role?: string, isSuper?: boolean): string {
  if (isSuper) return "/admin/superadmin";
  if (role === "HM" || role === "HEAD_MASTER") return "/admin/hm";
  if (role === "ADMIN") return "/admin/coordinator";
  if (role === "HR") return "/admin/hr";
  if (role === "RN") return "/admin/rm";
  if (role === "CLIENT" || role === "PATIENT") return "/portal/client";
  if (role === "ACADEMY_STUDENT") return "/portal/student";
  if (role === "CONTENT_CREATOR") return "/portal/creator";
  return "/portal/caregiver";
}

export default function LoginPage({
  adminOnly = false,
  staffOnly = false,
  allowedRole = null,
  portalSlug = null,
  currentUser = null,
}: LoginPageProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [resetSent, setResetSent] = useState(false);
  const [resetLoading, setResetLoading] = useState(false);
  const [clientAuthMode, setClientAuthMode] = useState<"signin" | "register">("signin");
  const [regFullName, setRegFullName] = useState("");
  const [regUsername, setRegUsername] = useState("");
  const [regUsernameStatus, setRegUsernameStatus] = useState<{
    state: "idle" | "checking" | "available" | "taken" | "invalid";
    message?: string;
  }>({ state: "idle" });
  const [regPhone, setRegPhone] = useState("");
  const [regAccountType, setRegAccountType] = useState<"FAMILY_CARE_MANAGER" | "CARE_RECIPIENT">("FAMILY_CARE_MANAGER");
  const [regInviteCode, setRegInviteCode] = useState("");
  const [regReferralCode, setRegReferralCode] = useState(() => {
    const stored = getStoredReferralAttribution();
    return stored?.code || stored?.handle || "";
  });
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  React.useEffect(() => {
    const qRef = String(searchParams.get("ref") || "").trim();
    if (qRef) setRegReferralCode(qRef);
  }, [searchParams]);

  React.useEffect(() => {
    if (portalSlug !== "client" || clientAuthMode !== "register") return;
    const raw = regUsername.trim();
    if (!raw) {
      setRegUsernameStatus({ state: "idle" });
      return;
    }
    const fmt = validateUsernameFormat(raw);
    if (!fmt.valid) {
      setRegUsernameStatus({ state: "invalid", message: fmt.error });
      return;
    }
    let active = true;
    setRegUsernameStatus({ state: "checking" });
    const t = window.setTimeout(async () => {
      const res = await checkUsernameAvailabilityDual(fmt.normalized);
      if (!active) return;
      setRegUsernameStatus({
        state: res.available ? "available" : "taken",
        message: res.message,
      });
    }, 280);
    return () => {
      active = false;
      window.clearTimeout(t);
    };
  }, [regUsername, portalSlug, clientAuthMode]);

  const allowedRolesList = Array.isArray(allowedRole)
    ? allowedRole
    : allowedRole
    ? [allowedRole]
    : null;

  const meta = portalSlug ? PORTAL_META[portalSlug] : null;

  const handlePasswordReset = async () => {
    const cleanEmail = await resolveLoginEmail(email);
    if (!cleanEmail || !isValidEmailFormat(cleanEmail)) {
      setError("Please enter a valid email address or username (e.g., amaka.okafor or ada.4821) to reset your password.");
      return;
    }
    setResetLoading(true);
    setResetSent(false);
    setError("");
    try {
      await sendPasswordResetEmail(auth, cleanEmail);
      setResetSent(true);
    } catch (err: any) {
      setError(err.message || "Failed to send password reset link.");
    } finally {
      setResetLoading(false);
    }
  };

  const handleAuthResult = async (user: any) => {
    const normEmail = user.email?.toLowerCase().trim() || "";
    let profile: any = null;

    try {
      const userRef = doc(db, "users", user.uid);
      const userDoc = await getDoc(userRef);
      profile = userDoc.exists() ? userDoc.data() : null;

      if (!profile && normEmail && AUTO_USERS[normEmail]) {
        profile = {
          uid: user.uid,
          email: normEmail,
          ...AUTO_USERS[normEmail],
          ...(normEmail === "princewill.iwuoha@gmail.com" ? { isSuper: true } : {}),
          createdAt: new Date().toISOString(),
        };
        await setDoc(userRef, profile);
      }
    } catch (fsErr) {
      console.warn("Firestore profile lookup fallback:", fsErr);
      if (normEmail && AUTO_USERS[normEmail]) {
        profile = {
          uid: user.uid,
          email: normEmail,
          ...AUTO_USERS[normEmail],
          isSuper: normEmail === "princewill.iwuoha@gmail.com",
        };
      }
    }

    if (!profile && normEmail === "princewill.iwuoha@gmail.com") {
      profile = {
        uid: user.uid,
        email: normEmail,
        role: "ADMIN",
        isSuper: true,
        status: "active",
      };
    }

    if (portalSlug !== "student") {
      profile = await resolveAndSyncApprovedStaffOnSignIn(user, profile);
    }

    if (!profile && portalSlug === "student" && normEmail) {
      const recoveredName = (user.displayName || normEmail.split("@")[0] || "Academy Student").slice(0, 100);
      profile = {
        uid: user.uid,
        fullName: recoveredName,
        email: normEmail,
        role: "ACADEMY_STUDENT",
        userType: "PUBLIC",
        status: "ACTIVE",
        createdAt: new Date().toISOString(),
      };
      try {
        await setDoc(doc(db, "users", user.uid), profile);
      } catch (fsErr) {
        handleFirestoreError(fsErr, OperationType.CREATE, `users/${user.uid}`);
      }
      await loadOrCreateCertRecord(user.uid, {
        name: recoveredName,
        userType: "PUBLIC",
      }).catch(() => {});
      const qs = new URLSearchParams({
        name: recoveredName,
        userType: "PUBLIC",
        email: normEmail,
      });
      fetch(`/api/academy/curriculum/${encodeURIComponent(user.uid)}?${qs.toString()}`).catch(() => {});
    }

    if (profile) {
      const isUserSuper = normEmail === "princewill.iwuoha@gmail.com" || profile.isSuper === true;

      if (adminOnly && profile.role !== "ADMIN" && !isUserSuper) {
        await auth.signOut();
        setError("Credentials not found.");
        return;
      }

      if (staffOnly && profile.role === "CLIENT" && !isUserSuper) {
        await auth.signOut();
        setError("Credentials not found.");
        return;
      }

      if (allowedRolesList && (!allowedRolesList.includes(profile.role) || isUserSuper)) {
        await auth.signOut();
        setError("Credentials not found.");
        return;
      }

      const statusLower = String(profile.status || "").toLowerCase().trim();
      if (statusLower === "pending_review" || statusLower === "locked_pending_review") {
        await auth.signOut();
        setError(
          "Your VACS enrollment is currently Pending Review. A Super Admin or Coordinator will activate your account once KYC & Guarantors are reviewed."
        );
        return;
      }
      if (statusLower === "permanently_terminated" || statusLower === "deactivated") {
        await auth.signOut();
        setError("This VACS account has been deactivated. Please contact Super Admin.");
        return;
      }

      navigate(getDashboardRouteForRole(profile.role, isUserSuper));
    } else if (portalSlug === "student") {
      navigate("/dashboard/academy");
    } else {
      await auth.signOut();
      setError(
        "Your account does not have an active portal role yet. If you recently applied, please wait for Super Admin approval."
      );
    }
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    setLoading(true);

    try {
      const cleanEmail = await resolveLoginEmail(email);
      if (!isValidEmailFormat(cleanEmail)) {
        setError("Please enter a valid email address or username (e.g., amaka.okafor or ada.4821).");
        setLoading(false);
        return;
      }

      if (portalSlug === "client" && clientAuthMode === "register") {
        if (!regFullName.trim()) {
          setError("Please enter your full name.");
          setLoading(false);
          return;
        }
        const unameFmt = validateUsernameFormat(regUsername);
        if (!unameFmt.valid) {
          setError(unameFmt.error || "Please choose a valid unique username.");
          setLoading(false);
          return;
        }
        const avail = await checkUsernameAvailabilityDual(unameFmt.normalized);
        if (!avail.available) {
          setError(avail.message);
          setLoading(false);
          return;
        }

        const regCred = await createUserWithEmailAndPassword(auth, cleanEmail, password);
        const uid = regCred.user.uid;
        const nowIso = new Date().toISOString();
        const token = await regCred.user.getIdToken().catch(() => null);

        try {
          await completeAtomicUserIdentitySetup({
            uid,
            email: cleanEmail,
            fullName: regFullName.trim(),
            role: "CLIENT",
            usernameInput: unameFmt.normalized,
            referralCodeInput: regReferralCode.trim() || undefined,
            programType: "HOME_CARE",
            profilePatch: {
              phone: regPhone.trim(),
              subRole: regAccountType,
              status: "active",
              accountRef: `VACS-${uid.slice(-6).toUpperCase()}`,
            },
            idToken: token,
          });
        } catch (setupErr: any) {
          await regCred.user.delete().catch(() => {});
          throw setupErr;
        }

        try {
          await addDoc(collection(db, "notifications"), {
            userId: uid,
            type: "CLIENT_WELCOME",
            title: "Welcome to Visiting Angels Caregivers Solutions",
            message: `Welcome, ${regFullName.trim().split(" ")[0]}! You can add beneficiaries, view visits, and manage invoices right here.`,
            text: `Welcome to VACS! Add beneficiaries or review your care updates anytime.`,
            branchId: "owerri",
            read: false,
            createdAt: nowIso,
          });
        } catch {
          // non-blocking
        }

        if (token) {
          fetch("/api/client/welcome", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({
              email: cleanEmail,
              fullName: regFullName.trim(),
              accountType: regAccountType,
            }),
          }).catch(() => {});

          if (regInviteCode.trim()) {
            await fetch("/api/family/access/accept", {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${token}`,
              },
              body: JSON.stringify({ verificationCode: regInviteCode.trim().toUpperCase() }),
            }).catch(() => {});
          }
        }
        navigate("/portal/client");
        return;
      }

      try {
        const userCredential = await signInWithEmailAndPassword(auth, cleanEmail, password);
        await handleAuthResult(userCredential.user);
      } catch (signInErr: any) {
        const isSpecialTestUser =
          cleanEmail.endsWith(".test") || cleanEmail === "princewill.iwuoha@gmail.com";
        let canFirstLoginProvision = isSpecialTestUser;
        let mustChangeAfterProvision = false;
        if (!canFirstLoginProvision && signInErr.code === "auth/invalid-credential" && password) {
          try {
            const checkRes = await fetch("/api/auth/check-provisioned", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ email: cleanEmail, password }),
            });
            if (checkRes.ok) {
              const checkData = await checkRes.json();
              canFirstLoginProvision = Boolean(checkData?.provisioned);
              mustChangeAfterProvision = Boolean(checkData?.mustChangePassword);
            }
          } catch {
            canFirstLoginProvision = false;
          }
        }
        if (signInErr.code === "auth/invalid-credential" && canFirstLoginProvision) {
          try {
            const autoReg = await createUserWithEmailAndPassword(auth, cleanEmail, password);
            if (mustChangeAfterProvision) {
              await setDoc(
                doc(db, "users", autoReg.user.uid),
                {
                  uid: autoReg.user.uid,
                  email: cleanEmail,
                  role: "CLIENT",
                  subRole: "CARE_RECIPIENT",
                  status: "active",
                  mustChangePassword: true,
                  updatedAt: new Date().toISOString(),
                },
                { merge: true }
              ).catch(() => {});
            }
            await handleAuthResult(autoReg.user);
            return;
          } catch (regErr: any) {
            if (regErr.code === "auth/email-already-in-use") {
              throw signInErr;
            }
            throw regErr;
          }
        }
        throw signInErr;
      }
    } catch (err: any) {
      let message = "Credentials not found.";
      if (err.code === "auth/invalid-email") {
        message = "Please enter a valid email address or username.";
      } else if (err.code === "auth/too-many-requests") {
        message = "Too many failed attempts. Please wait a few minutes before trying again.";
      } else if (err.message && !err.code?.startsWith("auth/")) {
        message = err.message;
      }
      setError(message);
    } finally {
      setLoading(false);
    }
  };

  const portalHeading = adminOnly
    ? "Super Admin Sign In"
    : meta?.heading || "VACS Portal Sign In";

  const portalSubheading = adminOnly
    ? "Enter your Super Admin email and password"
    : meta?.subheading || "Enter your username or email and password";

  return (
    <MainLayout>
      <div className="min-h-[calc(100dvh-64px)] bg-[#F7F8FA] pt-20 sm:pt-24 lg:pt-32 pb-16 px-4 sm:px-6 flex items-center justify-center font-sans">
        <div className="w-full max-w-md space-y-6">
          <div className="text-center space-y-3">
            <div className="flex items-center justify-center">
              <Link
                to="/"
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold text-[#667085] hover:text-[#212E61] hover:bg-white transition-colors min-h-[44px]"
              >
                <ArrowLeft size={15} />
                <span>Back to Home</span>
              </Link>
            </div>

            <div className="flex justify-center">
              <Logo size="lg" />
            </div>

            {meta && (
              <p className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#86602B]">
                <Lock size={13} />
                <span>{meta.badge}</span>
              </p>
            )}

            <div className="space-y-1">
              <h1 className="text-2xl sm:text-[28px] font-bold text-[#212E61] tracking-tight">
                {portalHeading}
              </h1>
              <p className="text-sm font-medium text-[#667085]">
                {portalSubheading}
              </p>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-[#E6EAF0] shadow-sm p-6 sm:p-8 space-y-5">
            {currentUser && !currentUser.needsProfile && (
              <div className="p-4 rounded-xl bg-[#EEF6F6] border border-[#A3C7CF] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-bold text-[#212E61]">
                    Already signed in as {currentUser.fullName || currentUser.email}
                  </p>
                  <p className="text-xs text-[#475569] mt-0.5">
                    Open your assigned dashboard or sign in below to switch accounts.
                  </p>
                </div>
                <Button
                  type="button"
                  size="sm"
                  onClick={() =>
                    navigate(
                      getDashboardRouteForRole(
                        currentUser.role,
                        currentUser.isSuper === true ||
                          currentUser.email?.toLowerCase().trim() === "princewill.iwuoha@gmail.com"
                      )
                    )
                  }
                  className="rounded-xl shrink-0"
                >
                  Open Dashboard
                </Button>
              </div>
            )}

            {searchParams.get("reason") === "inactivity" && (
              <div className="bg-[#FEF3C7] border border-[#FDE68A] text-[#92400E] text-xs font-semibold p-4 rounded-xl flex items-start gap-2.5">
                <Clock size={18} className="shrink-0 mt-0.5 text-[#92400E]" />
                <span className="leading-relaxed">
                  You were automatically signed out due to inactivity to protect your account. Please sign in again.
                </span>
              </div>
            )}

            {error && (
              <div className="bg-[#FEE2E2] border border-[#FECACA] text-[#991B1B] text-xs font-semibold p-4 rounded-xl">
                <div className="flex items-start gap-2.5">
                  <ShieldAlert size={18} className="shrink-0 mt-0.5" />
                  <span className="flex-1 min-w-0 break-words leading-relaxed">{error}</span>
                </div>
              </div>
            )}

            {resetSent && (
              <div className="bg-[#EEF6F6] border border-[#A3C7CF] text-[#212E61] text-xs font-semibold p-4 rounded-xl">
                Password reset link sent. Please check your email inbox.
              </div>
            )}

            {portalSlug === "client" && (
              <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0]">
                <button
                  type="button"
                  onClick={() => { setClientAuthMode("signin"); setError(""); }}
                  className={`h-9 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                    clientAuthMode === "signin"
                      ? "bg-[#212E61] text-white"
                      : "text-[#667085] hover:text-[#212E61]"
                  }`}
                >
                  Sign In
                </button>
                <button
                  type="button"
                  onClick={() => { setClientAuthMode("register"); setError(""); }}
                  className={`h-9 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                    clientAuthMode === "register"
                      ? "bg-[#212E61] text-white"
                      : "text-[#667085] hover:text-[#212E61]"
                  }`}
                >
                  Create Account
                </button>
              </div>
            )}

            <form onSubmit={handleFormSubmit} className="space-y-4">
              {portalSlug === "client" && clientAuthMode === "register" && (
                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-semibold text-[#667085] mb-1">Full Name *</label>
                    <input
                      type="text"
                      required
                      value={regFullName}
                      onChange={(e) => setRegFullName(e.target.value)}
                      placeholder="e.g. Mrs. Folake Adeyemi"
                      className="w-full h-11 px-3.5 bg-[#F7F8FA] rounded-xl border border-[#E6EAF0] text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#667085] mb-1">
                      Unique Username *
                    </label>
                    <input
                      type="text"
                      required
                      value={regUsername}
                      onChange={(e) => setRegUsername(e.target.value)}
                      placeholder="e.g. folake_care"
                      className="w-full h-11 px-3.5 bg-[#F7F8FA] rounded-xl border border-[#E6EAF0] text-sm font-mono lowercase"
                    />
                    {regUsernameStatus.state === "checking" && (
                      <p className="text-[11px] text-[#667085] mt-1">Checking username availability...</p>
                    )}
                    {regUsernameStatus.state === "available" && (
                      <p className="text-[11px] font-semibold text-[#065F46] mt-1">{regUsernameStatus.message}</p>
                    )}
                    {(regUsernameStatus.state === "taken" || regUsernameStatus.state === "invalid") && (
                      <p className="text-[11px] font-semibold text-[#991B1B] mt-1">{regUsernameStatus.message}</p>
                    )}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-[#667085] mb-1">Phone Number</label>
                      <input
                        type="tel"
                        value={regPhone}
                        onChange={(e) => setRegPhone(e.target.value)}
                        placeholder="+234 800 000 0000"
                        className="w-full h-11 px-3.5 bg-[#F7F8FA] rounded-xl border border-[#E6EAF0] text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#667085] mb-1">Account Type</label>
                      <select
                        value={regAccountType}
                        onChange={(e) => setRegAccountType(e.target.value as any)}
                        className="w-full h-11 px-3 bg-[#F7F8FA] rounded-xl border border-[#E6EAF0] text-sm"
                      >
                        <option value="FAMILY_CARE_MANAGER">Family Care Manager</option>
                        <option value="CARE_RECIPIENT">Care Recipient</option>
                      </select>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-[#667085] mb-1">
                        Family Invite Code (Optional)
                      </label>
                      <input
                        type="text"
                        value={regInviteCode}
                        onChange={(e) => setRegInviteCode(e.target.value)}
                        placeholder="Family code"
                        className="w-full h-11 px-3.5 bg-[#F7F8FA] rounded-xl border border-[#E6EAF0] text-sm uppercase"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#667085] mb-1">
                        Referral Code (Optional)
                      </label>
                      <input
                        type="text"
                        value={regReferralCode}
                        onChange={(e) => setRegReferralCode(e.target.value)}
                        placeholder="VACS-XXXXXX"
                        className="w-full h-11 px-3.5 bg-[#F7F8FA] rounded-xl border border-[#E6EAF0] text-sm font-mono"
                      />
                    </div>
                  </div>
                </div>
              )}
              <div>
                <label className="block text-xs font-semibold text-[#667085] mb-1.5">
                  Username or Email
                </label>
                <input
                  type="text"
                  autoComplete="username"
                  placeholder={
                    portalSlug === "staff"
                      ? "Enter your work email or username"
                      : portalSlug === "rn-supervisor"
                      ? "Enter your RN email or username"
                      : portalSlug === "hr"
                      ? "Enter your HR email or username"
                      : portalSlug === "client"
                      ? "Enter your email or username"
                      : portalSlug === "student"
                      ? "Enter your student email address"
                      : "Enter your email or username"
                  }
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full h-12 px-4 bg-[#F7F8FA] rounded-xl border border-[#E6EAF0] focus:border-[#212E61] focus:bg-white text-[#263044] text-sm font-medium outline-none transition-colors"
                  required
                />
              </div>

              <div>
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <label className="block text-xs font-semibold text-[#667085]">
                    Password
                  </label>
                  <button
                    type="button"
                    onClick={handlePasswordReset}
                    className="text-xs font-semibold text-[#212E61] hover:text-[#86602B] hover:underline cursor-pointer"
                    disabled={resetLoading}
                  >
                    {resetLoading ? "Sending link..." : "Forgot password?"}
                  </button>
                </div>
                <div className="relative">
                  <input
                    type={showPassword ? "text" : "password"}
                    autoComplete="current-password"
                    placeholder="Enter your password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full h-12 pl-4 pr-12 bg-[#F7F8FA] rounded-xl border border-[#E6EAF0] focus:border-[#212E61] focus:bg-white text-[#263044] text-sm font-medium outline-none transition-colors"
                    required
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
                className="w-full h-12 text-sm font-semibold rounded-xl"
                disabled={loading}
              >
                {loading
                  ? portalSlug === "client" && clientAuthMode === "register"
                    ? "Creating Account..."
                    : "Signing in..."
                  : portalSlug === "client" && clientAuthMode === "register"
                  ? "Register & Open Family Portal"
                  : "Sign In"}
              </Button>
            </form>

            {!adminOnly && (
              <div className="pt-5 border-t border-[#E6EAF0] text-center space-y-3">
                <p className="text-xs font-medium text-[#667085]">
                  {portalSlug === "client" ? (
                    <>
                      New family seeking home care?{" "}
                      <Link
                        to="/enroll"
                        className="text-[#212E61] font-semibold hover:text-[#86602B] hover:underline"
                      >
                        Client Signup
                      </Link>
                    </>
                  ) : portalSlug === "student" ? (
                    <>
                      New E-Academy learner?{" "}
                      <Link
                        to="/dashboard/academy"
                        className="text-[#212E61] font-semibold hover:text-[#86602B] hover:underline"
                      >
                        Enroll at VACS E-Academy
                      </Link>
                    </>
                  ) : (
                    <>
                      New caregiver, RN supervisor, or coordinator?{" "}
                      <Link
                        to="/careers"
                        className="text-[#212E61] font-semibold hover:text-[#86602B] hover:underline"
                      >
                        Apply via Careers
                      </Link>
                    </>
                  )}
                </p>
              </div>
            )}
          </div>
        </div>
      </div>
    </MainLayout>
  );
}
