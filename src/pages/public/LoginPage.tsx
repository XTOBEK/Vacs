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
import MainLayout from "../../components/layout/MainLayout";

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
      setError("Please enter a valid email address or username (e.g., amaka.okafor or rn.chidinma) to reset your password.");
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

      const isUserSuper = normEmail === "princewill.iwuoha@gmail.com" || profile.isSuper === true;

      if (adminOnly && profile.role !== "ADMIN" && !isUserSuper) {
        await auth.signOut();
        setError("This portal is restricted to Administrators only.");
        return;
      }

      if (allowedRolesList && !allowedRolesList.includes(profile.role)) {
        const correctPortal = getPortalRouteForRole(profile.role, isUserSuper);
        await auth.signOut();
        setSuggestedPortal(correctPortal);
        setError(
          `Wrong portal for your role (${profile.role}). This sign-in page is strictly locked to ${
            meta?.heading || allowedRolesList.join(", ")
          }.`
        );
        return;
      }

      if (isUserSuper) navigate("/superadmin");
      else if (profile.role === "ADMIN") navigate("/admin");
      else if (profile.role === "RN") navigate("/rn");
      else if (profile.role === "CLIENT") navigate("/client");
      else navigate("/caregiver");
    } else {
      navigate("/enroll");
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
    <MainLayout>
      <div className="min-h-[calc(100vh-80px)] bg-[#F7F8FA] pt-28 pb-16 px-4 sm:px-6 flex items-center justify-center font-sans">
        <div className="w-full max-w-md space-y-6">
          <div className="text-center space-y-3">
            <div className="flex items-center justify-center gap-3">
              <Link
                to="/portals"
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold text-[#667085] hover:text-[#212E61] hover:bg-white transition-colors min-h-[44px]"
              >
                <ArrowLeft size={15} />
                <span>All Portals</span>
              </Link>
              <Link
                to="/"
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold text-[#667085] hover:text-[#212E61] hover:bg-white transition-colors min-h-[44px]"
              >
                <span>Home</span>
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
            {dedicatedUrl && (
              <div className="p-3 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[#667085]">Portal Link</p>
                  <p className="text-xs font-mono font-semibold text-[#212E61] truncate">
                    {dedicatedUrl}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleCopyDedicatedLink}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-[#E6EAF0] text-xs font-semibold text-[#212E61] hover:bg-[#EEF6F6] cursor-pointer shrink-0"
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
              <div className="bg-[#EEF6F6] border border-[#A3C7CF] text-[#212E61] text-xs font-semibold p-4 rounded-xl">
                Password reset link sent. Please check your email inbox.
              </div>
            )}

            <form onSubmit={handleFormSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-[#667085] mb-1.5">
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
                {loading ? "Signing in..." : "Sign In"}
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
                        Start Care Assessment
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
                <div className="flex flex-wrap items-center justify-center gap-3 text-xs font-semibold text-[#667085]">
                  <Link to="/portals" className="hover:text-[#212E61] transition-colors">
                    All Portals Directory
                  </Link>
                  <span aria-hidden="true">·</span>
                  <Link to="/login/coordinator" className="hover:text-[#212E61] transition-colors">
                    Coordinator Login
                  </Link>
                  <span aria-hidden="true">·</span>
                  <Link to="/login/superadmin" className="hover:text-[#212E61] transition-colors">
                    Super Admin
                  </Link>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </MainLayout>
  );
}
