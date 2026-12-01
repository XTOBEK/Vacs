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
        throw new Error("ACCESS REVOKED: This account has been locked due to clinical protocol violations or deactivation.");
      }

      const isSuper = normEmail === "princewill.iwuoha@gmail.com" || profile.isSuper === true;

      if (adminOnly && profile.role !== "ADMIN" && !isSuper) {
        await auth.signOut();
        throw new Error("This access point is restricted to Super Admins only.");
      }
      if (allowedRolesList && !allowedRolesList.includes(profile.role) && !isSuper) {
        await auth.signOut();
        throw new Error(`This access point is restricted to ${allowedRolesList.join(" / ")} accounts only.`);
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
      console.error(err);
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
    ? "Control Gate"
    : isSignUp
    ? "Identity Creation"
    : allowedRolesList?.includes("CLIENT") && allowedRolesList.length === 1
    ? "Client & Family Access"
    : allowedRolesList
    ? "Staff Portal Access"
    : "System Access";

  const portalSubheading = adminOnly
    ? "Root Audit Credentials Required"
    : isSignUp
    ? "Register Professional ID"
    : allowedRolesList?.includes("CLIENT") && allowedRolesList.length === 1
    ? "Patient & Family Care Portal"
    : allowedRolesList
    ? "RN, Caregiver & Admin Sign In"
    : "Identity Verification Node";

  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6 selection:bg-blue-100 font-sans">
      <div className="w-full max-w-md">
        <div className="text-center mb-10">
          <Link to="/" className="inline-flex items-center gap-2 text-[10px] font-black uppercase tracking-[0.2em] text-slate-400 hover:text-blue-600 mb-10 transition-colors">
            <ArrowLeft size={14} strokeWidth={3} /> Return to Public Front
          </Link>
          <div className="flex justify-center mb-6">
            <Logo size="lg" />
          </div>
          <h1 className="text-3xl font-black text-[#0B1D45] tracking-tighter uppercase italic">
            {portalHeading}
          </h1>
          <p className="text-slate-400 text-[10px] font-black uppercase tracking-[0.3em] mt-2">
            {portalSubheading}
          </p>
        </div>

        <div className="bg-[#0B1D45] rounded-[2.5rem] shadow-[0_25px_50px_-12px_rgba(0,0,0,0.08)] border border-white/10 p-10 md:p-12 relative overflow-hidden">
          <div className="absolute top-0 right-0 w-32 h-32 bg-white/5 rounded-full blur-3xl -mr-16 -mt-16"></div>

          <div className="relative z-10 space-y-6">
            {error && (
              <div className="bg-red-50/10 border border-red-500/20 text-red-400 text-[11px] font-black uppercase tracking-tight p-4 rounded-2xl flex items-center gap-3 animate-shake">
                <ShieldAlert size={16} className="shrink-0" />
                <span className="flex-1">{error}</span>
              </div>
            )}

            {resetSent && (
              <div className="bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-[10px] font-black uppercase tracking-widest p-4 rounded-xl mb-4 flex items-center gap-2">
                <div className="w-2 h-2 bg-emerald-500 rounded-full animate-ping"></div>
                <span>Security key reset link sent! Check your email inbox.</span>
              </div>
            )}

            <form onSubmit={handleFormSubmit} className="space-y-4">
              {isSignUp && (
                <input
                  type="text"
                  placeholder="Full Legal Name"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full p-4 bg-white/10 rounded-2xl border border-white/20 focus:ring-2 focus:ring-[#C5A069] text-white text-sm font-bold placeholder:text-slate-500"
                  required
                />
              )}
              <input
                type="text"
                autoComplete="username"
                placeholder="Email or username (e.g. princewill.iwuoha)"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full p-4 bg-white/10 rounded-2xl border border-white/20 focus:ring-2 focus:ring-[#C5A069] text-white text-sm font-bold placeholder:text-slate-500"
                required
              />
              <div className="relative">
                <input
                  type={showPassword ? "text" : "password"}
                  autoComplete={isSignUp ? "new-password" : "current-password"}
                  placeholder="Security Key (Password)"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full p-4 pr-12 bg-white/10 rounded-2xl border border-white/20 focus:ring-2 focus:ring-[#C5A069] text-white text-sm font-bold placeholder:text-slate-500"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white transition-colors"
                >
                  {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>

              {!isSignUp && (
                <div className="flex justify-end px-2">
                  <button
                    type="button"
                    onClick={handlePasswordReset}
                    className="text-[9px] font-black uppercase tracking-widest text-[#C5A069]/60 hover:text-[#C5A069] transition-colors cursor-pointer"
                    disabled={resetLoading}
                  >
                    {resetLoading ? "Transmitting Reset Link..." : "Forgot Security Key?"}
                  </button>
                </div>
              )}

              <Button type="submit" className="w-full h-14 text-xs font-black uppercase tracking-[0.2em] shadow-xl shadow-[#C5A069]/10 rounded-full bg-[#C5A069] text-[#0B1D45] hover:bg-[#B49158]" disabled={loading}>
                {loading ? "Decrypting..." : (isSignUp ? "Generate Professional ID" : "Verify & Sign In")}
              </Button>
            </form>

            <p className="text-[10px] text-center text-slate-400 font-medium leading-relaxed italic">
              VACS treats all institutional and personal emails with high-grade clinical encryption.
            </p>
          </div>

          {!adminOnly && (
            <div className="mt-10 pt-8 border-t border-white/10 text-center relative z-10 space-y-4">
              <p className="text-xs text-slate-400 font-bold uppercase tracking-widest leading-relaxed">
                {isSignUp ? "Already have a node ID?" : "No ID found?"}{" "}
                <button
                  type="button"
                  onClick={() => setIsSignUp(!isSignUp)}
                  className="text-[#C5A069] hover:underline font-black"
                >
                  {isSignUp ? "Return to Sign In" : "Register Now"}
                </button>
              </p>
              <div className="flex items-center justify-center gap-4 text-[10px] font-black uppercase tracking-widest text-slate-400">
                <Link to="/superadmin" className="hover:text-white transition-colors">Sovereign Gate</Link>
                <span>•</span>
                <Link to="/admin" className="hover:text-white transition-colors">Coordinator Gate</Link>
              </div>
            </div>
          )}
        </div>

        <div className="mt-12 text-center text-[9px] text-slate-300 font-black uppercase tracking-[0.4em] leading-loose">
          Encrypted Healthcare Interface <br />
          &copy; 2026 Visiting Angels Caregivers Solutions
        </div>
      </div>
    </div>
  );
}
