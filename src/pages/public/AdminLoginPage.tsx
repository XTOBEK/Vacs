import React, { useState } from "react";
import { useNavigate, Link, useSearchParams } from "react-router-dom";
import { Button } from "../../components/ui/Button";
import { ShieldAlert, ArrowLeft, Activity, Eye, EyeOff, Clock } from "lucide-react";
import { auth, db } from "../../lib/firebase";
import {
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail
} from "firebase/auth";
import { doc, getDoc, setDoc } from "firebase/firestore";
import Logo from "../../components/ui/Logo";
import { AUTO_USERS, isValidEmailFormat } from "../../lib/autoUsers";
import { resolveLoginEmail } from "../../lib/usernameResolver";
import { resolveAndSyncApprovedStaffOnSignIn } from "../../lib/staffProfileResolver";

interface AdminLoginPageProps {
  isSuper?: boolean;
  isHM?: boolean;
}

export default function AdminLoginPage({ isSuper = false, isHM = false }: AdminLoginPageProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [resetSent, setResetSent] = useState(false);
  const [resetLoading, setResetLoading] = useState(false);
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const handlePasswordReset = async () => {
    const cleanEmail = await resolveLoginEmail(email);
    if (!cleanEmail || !isValidEmailFormat(cleanEmail)) {
      setError("Please enter a valid Email address (or username like princewill.iwuoha) to receive a reset link.");
      return;
    }
    setResetLoading(true);
    setResetSent(false);
    setError("");
    try {
      await sendPasswordResetEmail(auth, cleanEmail);
      setResetSent(true);
    } catch (err: any) {
      setError(err.message || "Failed to transmit password reset signal.");
    } finally {
      setResetLoading(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    setLoading(true);

    const cleanEmail = await resolveLoginEmail(email);
    if (!isValidEmailFormat(cleanEmail)) {
      setError("Please enter a valid email address or username (e.g. princewill.iwuoha or coordinator).");
      setLoading(false);
      return;
    }

    try {
      let user;
      try {
        const userCredential = await signInWithEmailAndPassword(auth, cleanEmail, password);
        user = userCredential.user;
      } catch (signInErr: any) {
        const isSpecialUser = cleanEmail.endsWith(".test") || cleanEmail === "princewill.iwuoha@gmail.com";
        let canFirstLoginProvision = isSpecialUser;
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
            }
          } catch {
            canFirstLoginProvision = false;
          }
        }
        if (signInErr.code === "auth/invalid-credential" && canFirstLoginProvision) {
          try {
            const autoReg = await createUserWithEmailAndPassword(auth, cleanEmail, password);
            user = autoReg.user;
          } catch (regErr: any) {
            if (regErr.code === "auth/email-already-in-use") {
              throw signInErr;
            }
            throw regErr;
          }
        } else {
          throw signInErr;
        }
      }

      const userEmail = user.email?.toLowerCase().trim() || "";
      let userData: any = null;

      try {
        const userRef = doc(db, "users", user.uid);
        const userDoc = await getDoc(userRef);
        userData = userDoc.exists() ? userDoc.data() : null;

        if (!userData && userEmail && AUTO_USERS[userEmail]) {
          userData = {
            uid: user.uid,
            email: userEmail,
            ...AUTO_USERS[userEmail],
            ...(userEmail === "princewill.iwuoha@gmail.com" ? { isSuper: true } : {}),
            createdAt: new Date().toISOString()
          };
          await setDoc(userRef, userData);
        }
      } catch (fsErr) {
        console.warn("Firestore admin profile fallback:", fsErr);
        if (userEmail && AUTO_USERS[userEmail]) {
          userData = {
            uid: user.uid,
            email: userEmail,
            ...AUTO_USERS[userEmail],
            isSuper: userEmail === "princewill.iwuoha@gmail.com"
          };
        }
      }

      if (!isSuper) {
        userData = await resolveAndSyncApprovedStaffOnSignIn(user, userData);
      }

      if (isHM) {
        const isSuperCheck = userEmail === "princewill.iwuoha@gmail.com" || userData?.isSuper === true;
        const roleUpper = String(userData?.role || "").toUpperCase().trim();
        const isHMCheck = roleUpper === "HM" || roleUpper === "HEAD_MASTER" || userEmail === "hm@vacs.test";
        if (!isSuperCheck && !isHMCheck) {
          await auth.signOut();
          throw new Error("Credentials not found. Head Master access required.");
        }
        const statusLower = String(userData?.status || "").toLowerCase().trim();
        if (statusLower === "pending_review" || statusLower === "locked_pending_review") {
          await auth.signOut();
          throw new Error("Your Head Master account is Pending Review by Super Admin.");
        }
        navigate("/admin/hm");
      } else if (isSuper) {
        const checkSuper = userEmail === "princewill.iwuoha@gmail.com" || userData?.isSuper === true;
        if (checkSuper) {
          navigate("/admin/superadmin");
        } else {
          await auth.signOut();
          throw new Error("Credentials not found.");
        }
      } else {
        const isSuperCheck = userEmail === "princewill.iwuoha@gmail.com" || userData?.isSuper === true;
        if (isSuperCheck || (userData?.role !== "ADMIN" && userEmail !== "coordinator@vacs.test")) {
          await auth.signOut();
          throw new Error("Credentials not found.");
        }
        const statusLower = String(userData?.status || "").toLowerCase().trim();
        if (statusLower === "pending_review" || statusLower === "locked_pending_review") {
          await auth.signOut();
          throw new Error("Your coordinator account is Pending Review by Super Admin.");
        }
        navigate("/admin/coordinator");
      }
    } catch (err: any) {
      let message = "Credentials not found.";

      if (err.code === "auth/invalid-email") {
        message = "Please enter a valid email address or username.";
      } else if (err.code === "auth/too-many-requests") {
        message = "Security lock active due to too many failed attempts. Please try again in a few minutes.";
      } else if (err.message && !err.code?.startsWith("auth/")) {
        message = err.message;
      }

      setError(message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F7F8FA] flex flex-col items-center justify-center p-4 sm:p-6 font-sans text-[#263044]">
      <div className="w-full max-w-md space-y-6">
        <div className="flex justify-center">
          <Link
            to="/"
            className="inline-flex items-center gap-2 text-xs font-semibold text-[#667085] hover:text-[#212E61] transition-colors"
          >
            <ArrowLeft size={15} /> Back to Home
          </Link>
        </div>

        <div className="bg-white rounded-2xl border border-[#E6EAF0] shadow-sm overflow-hidden">
          <div className="bg-[#212E61] px-6 py-7 sm:px-8 text-center text-white space-y-3">
            <div className="flex justify-center">
              <div className="p-2.5 bg-white/10 rounded-xl border border-white/15">
                <Logo size="md" inverted />
              </div>
            </div>
            <div>
              <span className="inline-block px-3 py-1 rounded-md bg-white/15 text-[#F7F0E4] text-xs font-semibold mb-2">
                {isSuper ? "Super Admin Access" : isHM ? "Academy Head Master Access" : "Branch Coordinator Access"}
              </span>
              <h1 className="text-2xl font-bold tracking-tight">
                {isSuper ? "Super Admin Sign In" : isHM ? "Head Master Sign In" : "Branch Coordinator Sign In"}
              </h1>
              <p className="text-white/80 text-xs mt-1">
                {isSuper
                  ? "Manage care rates, staff approvals, and agency records."
                  : isHM
                    ? "Manage VACS Academy students, study schedules, and exam grading."
                    : "Manage local visits, caregiver teams, and branch updates."}
              </p>
            </div>
          </div>

          <div className="p-6 sm:p-8 space-y-5">
            {searchParams.get("reason") === "inactivity" && (
              <div className="bg-[#FEF3C7] border border-[#FDE68A] text-[#92400E] text-xs font-semibold p-3.5 rounded-xl flex items-start gap-2.5">
                <Clock size={16} className="shrink-0 mt-0.5 text-[#92400E]" />
                <span className="leading-relaxed">
                  You were automatically signed out due to inactivity to protect this device. Please sign in again.
                </span>
              </div>
            )}

            {error && (
              <div className="bg-[#FEF2F2] border border-[#FECACA] text-[#991B1B] text-xs font-semibold p-3.5 rounded-xl flex items-start gap-2.5">
                <ShieldAlert size={16} className="shrink-0 mt-0.5" />
                <span className="flex-1 leading-relaxed">{error}</span>
              </div>
            )}

            {resetSent && (
              <div className="bg-[#D1FAE5] border border-[#A7F3D0] text-[#065F46] text-xs font-semibold p-3.5 rounded-xl leading-relaxed">
                Password reset email sent. Check your inbox to set a new password.
              </div>
            )}

            <form onSubmit={handleLogin} className="space-y-4">
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-[#263044]">
                  Email or Username
                </label>
                <input
                  type="text"
                  autoComplete="username"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full h-11 bg-[#F7F8FA] border border-[#E6EAF0] rounded-xl px-3.5 text-[#263044] text-sm font-medium focus:bg-white focus:border-[#212E61] outline-none transition-colors"
                  placeholder={
                    isSuper
                      ? "princewill.iwuoha@gmail.com"
                      : isHM
                        ? "hm@vacs.test or Head Master email"
                        : "princewill.iwuoha or coordinator@vacs.test"
                  }
                  required
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-[#263044]">
                  Password
                </label>
                <div className="relative">
                  <input
                    type={showPassword ? "text" : "password"}
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full h-11 bg-[#F7F8FA] border border-[#E6EAF0] rounded-xl px-3.5 pr-11 text-[#263044] text-sm font-medium focus:bg-white focus:border-[#212E61] outline-none transition-colors"
                    placeholder="Enter your password"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[#667085] hover:text-[#212E61] transition-colors cursor-pointer"
                  >
                    {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                  </button>
                </div>
              </div>

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={handlePasswordReset}
                  className="text-xs font-semibold text-[#212E61] hover:text-[#86602B] hover:underline transition-colors cursor-pointer"
                  disabled={resetLoading}
                >
                  {resetLoading ? "Sending reset email..." : "Forgot password? Reset via email"}
                </button>
              </div>

              <Button
                type="submit"
                disabled={loading}
                className="w-full h-11 bg-[#212E61] hover:bg-[#1A2550] text-white rounded-xl text-sm font-semibold"
              >
                {loading ? "Signing In..." : "Sign In"}
              </Button>
            </form>

            <div className="pt-5 border-t border-[#E6EAF0] flex flex-col items-center gap-3 text-center">
              <div className="flex flex-wrap items-center justify-center gap-3 text-xs font-semibold text-[#667085]">
                {isSuper ? (
                  <Link to="/login/coordinator" className="text-[#212E61] hover:underline">
                    Branch Coordinator Portal
                  </Link>
                ) : (
                  <Link to="/login/superadmin" className="text-[#212E61] hover:underline">
                    Super Admin Portal
                  </Link>
                )}
                <span aria-hidden="true">·</span>
                <Link to="/staff-login" className="hover:text-[#212E61]">
                  Staff Login
                </Link>
                <span aria-hidden="true">·</span>
                <Link to="/portals" className="hover:text-[#212E61]">
                  All Portals
                </Link>
                <span aria-hidden="true">·</span>
                <Link to="/careers" className="hover:text-[#212E61]">
                  Careers
                </Link>
              </div>
              <div className="inline-flex items-center gap-2 text-xs text-[#667085]">
                <Activity size={14} className="text-[#065F46]" />
                <span>Protected by VACS Staff Verification</span>
              </div>
            </div>
          </div>
        </div>

        <p className="text-center text-xs font-medium text-[#667085]">
          Visiting Angels Caregivers Solutions · Owerri, Imo State, Nigeria
        </p>
      </div>
    </div>
  );
}
