import React, { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { Button } from "../../components/ui/Button";
import { ArrowLeft, ShieldAlert, Eye, EyeOff, Lock, Check, Copy } from "lucide-react";
import { auth, db } from "../../lib/firebase";
import {
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
} from "firebase/auth";
import { doc, getDoc, setDoc } from "firebase/firestore";
import { AUTO_USERS, normalizeLoginIdentifier, isValidEmailFormat } from "../../lib/autoUsers";
import Logo from "../../components/ui/Logo";

interface LoginPageProps {
  adminOnly?: boolean;
  allowedRole?: string | string[] | null;
  portalSlug?: "caregiver" | "rn-supervisor" | "client" | null;
}

const PORTAL_META: Record<
  string,
  { heading: string; subheading: string; badge: string; path: string }
> = {
  caregiver: {
    heading: "Caregiver Portal (SCA / HCA)",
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
  client: {
    heading: "Client & Family Portal",
    subheading: "Sign in to view home care updates and invoices",
    badge: "Client & Family Access Only",
    path: "/client-login",
  },
};

function getPortalRouteForRole(role?: string, isSuper?: boolean): { label: string; path: string } {
  if (isSuper) return { label: "Super Admin Portal (/login/superadmin)", path: "/login/superadmin" };
  if (role === "ADMIN") return { label: "Branch Coordinator Portal (/login/coordinator)", path: "/login/coordinator" };
  if (role === "RN") return { label: "RN Supervisor Portal (/login/rn-supervisor)", path: "/login/rn-supervisor" };
  if (role === "CLIENT") return { label: "Client & Family Portal (/client-login)", path: "/client-login" };
  return { label: "Caregiver Portal (/login/caregiver)", path: "/login/caregiver" };
}

export default function LoginPage({
  adminOnly = false,
  allowedRole = null,
  portalSlug = null,
}: LoginPageProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [suggestedPortal, setSuggestedPortal] = useState<{ label: string; path: string } | null>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [resetSent, setResetSent] = useState(false);
  const [resetLoading, setResetLoading] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const navigate = useNavigate();

  const allowedRolesList = Array.isArray(allowedRole)
    ? allowedRole
    : allowedRole
    ? [allowedRole]
    : null;

  const meta = portalSlug ? PORTAL_META[portalSlug] : null;
  const origin =
    typeof window !== "undefined" ? window.location.origin : "https://visitingangels.com.ng";
  const dedicatedUrl = meta ? `${origin}${meta.path}` : null;

  const handleCopyDedicatedLink = async () => {
    if (!dedicatedUrl) return;
    try {
      await navigator.clipboard.writeText(dedicatedUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2500);
    } catch {
      // ignore clipboard errors
    }
  };

  const handlePasswordReset = async () => {
    const cleanEmail = normalizeLoginIdentifier(email);
    if (!cleanEmail || !isValidEmailFormat(cleanEmail)) {
      setError("Please enter a valid Email address or username (e.g., amaka.okafor or rn.chidinma) to reset your password.");
      return;
    }
    setResetLoading(true);
    setResetSent(false);
    setError("");
    setSuggestedPortal(null);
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
          isSuper: normEmail === "princewill.iwuoha@gmail.com",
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

    if (profile) {
      if (profile.status === "pending_review" || profile.status === "PENDING_REVIEW") {
        await auth.signOut();
        setError(
          "Your VACS enrollment is currently Pending Review. A Super Admin or Coordinator will activate your account once KYC & Guarantors are reviewed."
        );
        return;
      }

      if (
        profile.status === "locked_pending_review" ||
        profile.status === "permanently_terminated" ||
        profile.verificationStatus === "BLOCKED"
      ) {
        await auth.signOut();
        setError("Access revoked: This account has been locked due to safety review or deactivation.");
        return;
      }

      const isSuper = normEmail === "princewill.iwuoha@gmail.com" || profile.isSuper === true;

      if (adminOnly && profile.role !== "ADMIN" && !isSuper) {
        await auth.signOut();
        const rightPortal = getPortalRouteForRole(profile.role, isSuper);
        setSuggestedPortal(rightPortal);
        setError(`This access point is restricted to Administrators only. Please use ${rightPortal.label}.`);
        return;
      }

      // STRICT PORTAL ROLE ENFORCEMENT:
      // Dedicated routes (/login/caregiver, /login/rn-supervisor, /client-login) reject mismatched roles.
      if (allowedRolesList && allowedRolesList.length > 0) {
        const accountRole = profile.role || "CAREGIVER";
        const rolePermitted =
          allowedRolesList.includes(accountRole) &&
          !(isSuper && !allowedRolesList.includes("SUPERADMIN"));

        if (!rolePermitted) {
          await auth.signOut();
          const rightPortal = getPortalRouteForRole(accountRole, isSuper);
          setSuggestedPortal(rightPortal);
          setError(
            `Access restricted: This portal is strictly for ${allowedRolesList.join(" / ")} accounts. Your account belongs to ${rightPortal.label}.`
          );
          return;
        }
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
        navigate("/careers");
      }
    } else {
      await auth.signOut();
      setError("No active VACS staff or client profile was found for this account. Please complete VACS Enrollment first.");
    }
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSuggestedPortal(null);

    const cleanEmail = normalizeLoginIdentifier(email);
    if (!isValidEmailFormat(cleanEmail)) {
      setError("Please enter a valid email address or username (e.g., amaka.okafor or rn.chidinma).");
      return;
    }

    setLoading(true);

    try {
      try {
        const userCredential = await signInWithEmailAndPassword(auth, cleanEmail, password);
        await handleAuthResult(userCredential.user);
      } catch (signInErr: any) {
        const isSpecialTestUser = cleanEmail.endsWith(".test");
        if (signInErr.code === "auth/invalid-credential" && isSpecialTestUser) {
          try {
            const autoReg = await createUserWithEmailAndPassword(auth, cleanEmail, password);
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
      let message = "Incorrect username or password. Please check your details and try again.";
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
    <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center p-4 sm:p-6 font-sans">
      <div className="w-full max-w-md space-y-6">
        <div className="text-center space-y-3">
          <div className="flex items-center justify-center gap-4">
            <Link
              to="/portals"
              className="inline-flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold text-[#475569] hover:text-[#0F4C5C] hover:bg-white transition-colors min-h-[44px]"
            >
              <ArrowLeft size={15} />
              <span>All Portals</span>
            </Link>
            <Link
              to="/"
              className="inline-flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold text-[#475569] hover:text-[#0F4C5C] hover:bg-white transition-colors min-h-[44px]"
            >
              <span>Home</span>
            </Link>
          </div>

          <div className="flex justify-center">
            <Logo size="lg" />
          </div>

          {meta && (
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-[#E0F2FE] text-[#0F4C5C] border border-[#BAE6FD] text-xs font-semibold">
              <Lock size={13} />
              <span>{meta.badge}</span>
            </div>
          )}

          <div className="space-y-1">
            <h1 className="text-2xl sm:text-[28px] font-bold text-[#1E293B] tracking-tight">
              {portalHeading}
            </h1>
            <p className="text-sm font-medium text-[#475569]">
              {portalSubheading}
            </p>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-sm p-6 sm:p-8 space-y-5">
          {dedicatedUrl && (
            <div className="p-3 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-[12px] font-semibold text-[#475569]">Portal Link</p>
                <p className="text-xs font-mono font-semibold text-[#0F4C5C] truncate">
                  {dedicatedUrl}
                </p>
              </div>
              <button
                type="button"
                onClick={handleCopyDedicatedLink}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-[#E2E8F0] text-xs font-semibold text-[#1E293B] hover:bg-slate-100 cursor-pointer shrink-0"
              >
                {copiedLink ? <Check size={13} className="text-[#065F46]" /> : <Copy size={13} />}
                <span>{copiedLink ? "Copied" : "Copy"}</span>
              </button>
            </div>
          )}

          {error && (
            <div className="bg-[#FEE2E2] border border-[#FECACA] text-[#991B1B] text-xs font-semibold p-4 rounded-xl space-y-2">
              <div className="flex items-start gap-2.5">
                <ShieldAlert size={18} className="shrink-0 mt-0.5" />
                <span className="flex-1 min-w-0 break-words leading-relaxed">{error}</span>
              </div>
              {suggestedPortal && (
                <div className="pl-7">
                  <Link
                    to={suggestedPortal.path}
                    className="inline-block underline font-bold text-[#991B1B] hover:text-[#7F1D1D]"
                  >
                    Go to {suggestedPortal.label} &rarr;
                  </Link>
                </div>
              )}
            </div>
          )}

          {resetSent && (
            <div className="bg-[#D1FAE5] border border-[#A7F3D0] text-[#065F46] text-xs font-semibold p-4 rounded-xl">
              Password reset link sent. Please check your email inbox.
            </div>
          )}

          <form onSubmit={handleFormSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-[#475569] mb-1.5">
                Username or Email
              </label>
              <input
                type="text"
                autoComplete="username"
                placeholder={
                  portalSlug === "rn-supervisor"
                    ? "e.g. rn.chidinma or rn@vacs.test"
                    : portalSlug === "client"
                    ? "e.g. client or family@vacs.test"
                    : "e.g. amaka.okafor or caregiver@vacs.test"
                }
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
                <button
                  type="button"
                  onClick={handlePasswordReset}
                  className="text-xs font-semibold text-[#0F4C5C] hover:underline cursor-pointer"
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
              {loading ? "Signing in..." : "Sign In"}
            </Button>
          </form>

          {!adminOnly && (
            <div className="pt-5 border-t border-[#E2E8F0] text-center space-y-3">
              <p className="text-xs font-medium text-[#475569]">
                New caregiver, RN supervisor, or coordinator?{" "}
                <Link
                  to="/careers"
                  className="text-[#0F4C5C] font-semibold hover:underline"
                >
                  Apply via Careers
                </Link>
              </p>
              <div className="flex flex-wrap items-center justify-center gap-3 text-xs font-semibold text-[#475569]">
                <Link to="/portals" className="hover:text-[#0F4C5C] transition-colors">
                  All Portals Directory
                </Link>
                <span aria-hidden="true">·</span>
                <Link to="/login/coordinator" className="hover:text-[#0F4C5C] transition-colors">
                  Coordinator Login
                </Link>
                <span aria-hidden="true">·</span>
                <Link to="/login/superadmin" className="hover:text-[#0F4C5C] transition-colors">
                  Super Admin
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
