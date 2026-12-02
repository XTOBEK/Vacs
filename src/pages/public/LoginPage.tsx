import React, { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { Button } from "../../components/ui/Button";
import { ArrowLeft, ShieldAlert, Eye, EyeOff } from "lucide-react";
import { auth, db } from "../../lib/firebase";
import {
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  updateProfile,
  sendPasswordResetEmail
} from "firebase/auth";
import { doc, getDoc, setDoc } from "firebase/firestore";
import { AUTO_USERS, normalizeLoginIdentifier, isValidEmailFormat } from "../../lib/autoUsers";
import Logo from "../../components/ui/Logo";

interface LoginPageProps {
  adminOnly?: boolean;
  allowedRole?: string | string[] | null;
}

export default function LoginPage({ adminOnly = false, allowedRole = null }: LoginPageProps) {
  const [loading, setLoading] = useState(false);
  const [isSignUp, setIsSignUp] = useState(false);
  const [error, setError] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [fullName, setFullName] = useState("");
  const [resetSent, setResetSent] = useState(false);
  const [resetLoading, setResetLoading] = useState(false);
  const navigate = useNavigate();

  const allowedRolesList = Array.isArray(allowedRole)
    ? allowedRole
    : allowedRole
    ? [allowedRole]
    : null;

  const handlePasswordReset = async () => {
    const cleanEmail = normalizeLoginIdentifier(email);
    if (!cleanEmail || !isValidEmailFormat(cleanEmail)) {
      setError("Please enter a valid Email address (or username like princewill.iwuoha) to request a password reset.");
      return;
    }
    setResetLoading(true);
    setResetSent(false);
    setError("");
    try {
      await sendPasswordResetEmail(auth, cleanEmail);
      setResetSent(true);
    } catch (err: any) {
      setError(err.message || "Failed to send password-reset email.");
    } finally {
      setResetLoading(false);
    }
  };

  const handleAuthResult = async (user: any, isNewUser = false) => {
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
          isSuper: normEmail === "princewill.iwuoha@gmail.com",
          createdAt: new Date().toISOString()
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
          isSuper: normEmail === "princewill.iwuoha@gmail.com"
        };
      }
    }

    if (profile) {
      if (
        profile.status === "locked_pending_review" ||
        profile.status === "permanently_terminated" ||
        profile.verificationStatus === "BLOCKED"
      ) {
        await auth.signOut();
        setError("ACCESS REVOKED: This account has been locked due to safety review or deactivation.");
        return;
      }

      const isSuper = normEmail === "princewill.iwuoha@gmail.com" || profile.isSuper === true;

      if (adminOnly && profile.role !== "ADMIN" && !isSuper) {
        await auth.signOut();
        setError("This access point is restricted to Super Admins only.");
        return;
      }

      if (profile.role === "ADMIN" || isSuper) {
        navigate(isSuper ? "/superadmin" : "/admin");
      } else if (profile.role === "RN") {
        navigate("/rn");
      } else if (profile.role === "CAREGIVER") {
        navigate("/caregiver");
      } else if (profile.role === "CLIENT") {
        navigate("/client");
      } else {
        navigate(`/register/${allowedRolesList?.[0] || "CAREGIVER"}`);
      }
    } else if (normEmail === "princewill.iwuoha@gmail.com") {
      navigate("/superadmin");
    } else {
      navigate(`/register/${isNewUser && allowedRolesList?.[0] ? allowedRolesList[0] : "CAREGIVER"}`);
    }
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    const cleanEmail = normalizeLoginIdentifier(email);
    if (!isValidEmailFormat(cleanEmail)) {
      setError("Please enter a valid email address (or username like princewill.iwuoha, amaka.okafor, or rn.chidinma).");
      return;
    }

    setLoading(true);

    try {
      if (isSignUp) {
        const userCredential = await createUserWithEmailAndPassword(auth, cleanEmail, password);
        if (fullName) {
          await updateProfile(userCredential.user, { displayName: fullName });
        }
        await handleAuthResult(userCredential.user, true);
      } else {
        try {
          const userCredential = await signInWithEmailAndPassword(auth, cleanEmail, password);
          await handleAuthResult(userCredential.user);
        } catch (signInErr: any) {
          const isSpecialTestUser = cleanEmail.endsWith(".test");
          if (signInErr.code === "auth/invalid-credential" && isSpecialTestUser) {
            try {
              const autoReg = await createUserWithEmailAndPassword(auth, cleanEmail, password);
              await handleAuthResult(autoReg.user, true);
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
      }
    } catch (err: any) {
      let message = "Something went wrong. Please check your details and try again.";

      if (err.code === "auth/invalid-credential" || err.code === "auth/wrong-password") {
        message = "Incorrect email or password. Please check your spelling or click 'Forgot Security Key?' below.";
      } else if (err.code === "auth/invalid-email") {
        message = "Please enter a valid email address (or username 'princewill.iwuoha').";
      } else if (err.code === "auth/email-already-in-use") {
        message = "This email is already in use. Try signing in instead.";
      } else if (err.code === "auth/weak-password") {
        message = "Your password is too weak. Please use at least 6 characters.";
      } else if (err.code === "auth/too-many-requests") {
        message = "Access temporarily blocked due to too many failed attempts. Please wait a few minutes.";
      } else if (err.message) {
        message = err.message;
      }

      setError(message);
    } finally {
      setLoading(false);
    }
  };

  const portalHeading = adminOnly
    ? "Super Admin Sign In"
    : isSignUp
    ? "Create Staff Account"
    : allowedRolesList?.includes("CLIENT") && allowedRolesList.length === 1
    ? "Client & Family Portal"
    : allowedRolesList
    ? "VACS Staff Portal"
    : "VACS Portal Sign In";

  const portalSubheading = adminOnly
    ? "Enter your Super Admin email and password"
    : isSignUp
    ? "Register your Visiting Angels staff account"
    : allowedRolesList?.includes("CLIENT") && allowedRolesList.length === 1
    ? "Sign in to view home care updates"
    : allowedRolesList
    ? "Caregiver, RN Supervisor & Admin Access"
    : "Enter your username or email and password";

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center p-4 sm:p-6 font-sans">
      <div className="w-full max-w-md space-y-6">
        <div className="text-center space-y-4">
          <Link
            to="/"
            className="inline-flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold text-[#475569] hover:text-[#0F4C5C] hover:bg-white transition-colors min-h-[44px]"
          >
            <ArrowLeft size={15} />
            <span>Back to Home</span>
          </Link>
          <div className="flex justify-center">
            <Logo size="lg" />
          </div>
          <div className="space-y-1">
            <h1 className="text-2xl sm:text-[28px] font-bold text-[#1E293B] tracking-tight">
              {portalHeading}
            </h1>
            <p className="text-sm font-medium text-[#475569]">
              {portalSubheading}
            </p>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-sm p-6 sm:p-8 space-y-6">
          {error && (
            <div className="bg-[#FEE2E2] border border-[#FECACA] text-[#991B1B] text-xs font-semibold p-4 rounded-xl flex items-start gap-3">
              <ShieldAlert size={18} className="shrink-0 mt-0.5" />
              <span className="flex-1 min-w-0 break-words leading-relaxed">{error}</span>
            </div>
          )}

          {resetSent && (
            <div className="bg-[#D1FAE5] border border-[#A7F3D0] text-[#065F46] text-xs font-semibold p-4 rounded-xl flex items-center gap-2.5">
              <span>Password reset link sent. Please check your email inbox.</span>
            </div>
          )}

          <form onSubmit={handleFormSubmit} className="space-y-4">
            {isSignUp && (
              <div>
                <label className="block text-xs font-semibold text-[#475569] mb-1.5">
                  Full Name
                </label>
                <input
                  type="text"
                  placeholder="Enter your full name"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full h-12 px-4 bg-[#F8FAFC] rounded-xl border border-[#E2E8F0] focus:border-[#0F4C5C] focus:bg-white text-[#1E293B] text-sm font-medium outline-none transition-colors"
                  required
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-[#475569] mb-1.5">
                Username or Email
              </label>
              <input
                type="text"
                autoComplete="username"
                placeholder="e.g. amaka.okafor or rn.chidinma"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full h-12 px-4 bg-[#F8FAFC] rounded-xl border border-[#E2E8F0] focus:border-[#0F4C5C] focus:bg-white text-[#1E293B] text-sm font-medium outline-none transition-colors"
                required
              />
            </div>

            <div>
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <label className="block text-xs font-semibold text-[#475569]">
                  Password
                </label>
                {!isSignUp && (
                  <button
                    type="button"
                    onClick={handlePasswordReset}
                    className="text-xs font-semibold text-[#0F4C5C] hover:underline cursor-pointer"
                    disabled={resetLoading}
                  >
                    {resetLoading ? "Sending link..." : "Forgot password?"}
                  </button>
                )}
              </div>
              <div className="relative">
                <input
                  type={showPassword ? "text" : "password"}
                  autoComplete={isSignUp ? "new-password" : "current-password"}
                  placeholder="Enter your password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full h-12 pl-4 pr-12 bg-[#F8FAFC] rounded-xl border border-[#E2E8F0] focus:border-[#0F4C5C] focus:bg-white text-[#1E293B] text-sm font-medium outline-none transition-colors"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  className="absolute right-1 top-1/2 -translate-y-1/2 w-10 h-10 flex items-center justify-center rounded-lg text-[#475569] hover:text-[#1E293B] cursor-pointer"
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
                ? "Signing in..."
                : isSignUp
                ? "Create Account"
                : "Sign In"}
            </Button>
          </form>

          {!adminOnly && (
            <div className="pt-5 border-t border-[#E2E8F0] text-center space-y-3">
              <p className="text-xs font-medium text-[#475569]">
                {isSignUp ? "Already have an account?" : "Need a staff account?"}{" "}
                <button
                  type="button"
                  onClick={() => setIsSignUp(!isSignUp)}
                  className="text-[#0F4C5C] font-semibold hover:underline cursor-pointer"
                >
                  {isSignUp ? "Sign In" : "Register Now"}
                </button>
              </p>
              <div className="flex flex-wrap items-center justify-center gap-4 text-xs font-semibold text-[#475569]">
                <Link to="/superadmin" className="hover:text-[#0F4C5C] transition-colors">
                  Super Admin Access
                </Link>
                <span aria-hidden="true">·</span>
                <Link to="/admin" className="hover:text-[#0F4C5C] transition-colors">
                  Coordinator Access
                </Link>
              </div>
            </div>
          )}
        </div>

        <p className="text-center text-xs font-medium text-[#475569]">
          &copy; 2026 Visiting Angels Caregivers Solutions (VACS)
        </p>
      </div>
    </div>
  );
}
