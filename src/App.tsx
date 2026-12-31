/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { BrowserRouter, Routes, Route, Navigate, Link, useNavigate } from "react-router-dom";
import React, { useState, useEffect, useCallback } from "react";
import { auth, db, handleFirestoreError, OperationType } from "./lib/firebase";
import { onAuthStateChanged, signOut } from "firebase/auth";
import { doc, getDoc, setDoc } from "firebase/firestore";
import { ShieldAlert, Lock, ArrowRight, Gift, LayoutDashboard } from "lucide-react";
import { Button } from "./components/ui/Button";
import DashboardLayout from "./components/layout/DashboardLayout";
import { ForcePasswordChangeScreen } from "./components/auth/ForcePasswordChangeScreen";
import { safeParseJson } from "./lib/safeJson";
import LandingPage from "./pages/public/LandingPage";
import LoginPage from "./pages/public/LoginPage";
import RegistrationPage from "./pages/public/RegistrationPage";
import AboutPage from "./pages/public/AboutPage";
import ServicesPage from "./pages/public/ServicesPage";
import PricingPage from "./pages/public/PricingPage";
import ContactPage from "./pages/public/ContactPage";
import FAQPage from "./pages/public/FAQPage";
import CareersPage from "./pages/public/Careers";
import ApplicationForm from "./pages/public/ApplicationForm";
import AdminDashboard from "./pages/admin/AdminDashboard";
import SuperAdminDashboard from "./pages/superadmin/SuperAdminDashboard";
import HeadMasterDashboard from "./pages/hm/HeadMasterDashboard";
import SuperAdminReferralsPage from "./pages/superadmin/SuperAdminReferralsPage";
import ReferralsDashboardPanel from "./pages/shared/ReferralsDashboardView";
import ReferralRedirectPage from "./pages/public/ReferralRedirectPage";
import SignupPage from "./pages/public/SignupPage";
import AdminLoginPage from "./pages/public/AdminLoginPage";
import PortalDirectoryPage from "./pages/public/PortalDirectoryPage";
import NotFound from "./pages/public/NotFound";
import RNDashboard from "./pages/rn/RNDashboard";
import HRDashboard from "./pages/hr/HRDashboard";
import CaregiverDashboard from "./pages/caregiver/CaregiverDashboard";
import ClientDashboard from "./pages/client/ClientDashboard";
import StudentDashboard from "./pages/student/StudentDashboard";
import ContentCreatorDashboard from "./pages/creator/ContentCreatorDashboard";
import LegalPage from "./pages/public/LegalPage";
import VerifyCertificatePage from "./pages/public/VerifyCertificatePage";
import VerifyIdentityPage from "./pages/public/VerifyIdentityPage";
import AcademyPortalPage from "./pages/public/AcademyPortalPage";
import DownloadAppPage from "./pages/public/DownloadAppPage";
import NewOwerriPage from "./pages/public/NewOwerriPage";
import AutoLogoutManager from "./components/common/AutoLogoutManager";
import OfflineIndicator from "./components/pwa/OfflineIndicator";

import { AUTO_USERS } from "./lib/autoUsers";
import { getStoredReferralAttribution } from "./lib/referralEngine";
import { resolveAndSyncApprovedStaffOnSignIn } from "./lib/staffProfileResolver";
import { VacsDataProvider } from "./context/VacsDataContext";
import { PersistentTeamCliqShell } from "./components/care/PersistentTeamCliqShell";
import {
  clearSuperViewAs,
  getRoleLabelForViewAs,
  isRootSuperAdminUser,
  readSuperViewAsUser,
  subscribeSuperViewAs,
} from "./lib/superAdminViewAs";

function getHomePathForUser(user: any): string {
  if (!user) return "/staff-login";
  const isUserSuper =
    user?.email?.toLowerCase().trim() === "princewill.iwuoha@gmail.com" ||
    user?.isSuper === true;
  if (isUserSuper) return "/admin/superadmin";
  const role = String(user?.role || "").toUpperCase().trim();
  if (role === "HM" || role === "HEAD_MASTER") return "/admin/hm";
  if (role === "ADMIN") return "/admin/coordinator";
  if (role === "HR") return "/admin/hr";
  if (role === "RN") return "/admin/rm";
  if (role === "CLIENT") return "/portal/client";
  if (role === "ACADEMY_STUDENT") return "/portal/student";
  if (role === "CONTENT_CREATOR") return "/portal/creator";
  return "/portal/caregiver";
}

function getRoleDisplayName(user: any): string {
  const isUserSuper =
    user?.email?.toLowerCase().trim() === "princewill.iwuoha@gmail.com" ||
    user?.isSuper === true;
  if (isUserSuper) return "Super Admin";
  const role = String(user?.role || "").toUpperCase().trim();
  if (role === "HM" || role === "HEAD_MASTER") return "Academy Head Master (HM)";
  if (role === "ADMIN") return "Branch Coordinator";
  if (role === "HR") return "HR & Compliance Manager";
  if (role === "RN") return "Registered Nurse Supervisor (RN)";
  if (role === "CLIENT") return "Client / Family";
  if (role === "ACADEMY_STUDENT") return "Public Academy Student";
  if (role === "CONTENT_CREATOR") return "Content Creator Partner";
  if (role === "CAREGIVER") return "Caregiver";
  return "Signed-In Account";
}

function AccessRestrictedView({
  user,
  requiredLabel,
}: {
  user: any;
  requiredLabel: string;
}) {
  const homePath = getHomePathForUser(user);
  return (
    <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center p-4 sm:p-6 font-sans text-[#1E293B]">
      <div className="w-full max-w-md bg-white border border-[#E2E8F0] rounded-2xl p-6 sm:p-8 shadow-sm space-y-5 text-center">
        <div className="w-14 h-14 rounded-2xl bg-[#FEF2F2] border border-[#FECACA] text-[#991B1B] flex items-center justify-center mx-auto">
          <Lock size={26} />
        </div>
        <div className="space-y-2">
          <p className="text-xs font-bold uppercase tracking-wider text-[#991B1B]">
            Access Restricted · Role Isolated
          </p>
          <h1 className="text-xl sm:text-2xl font-bold text-[#212E61]">
            Portal Access Locked
          </h1>
          <p className="text-sm text-[#475569] leading-relaxed">
            This area is restricted to <span className="font-semibold text-[#1E293B]">{requiredLabel}</span> accounts. You are signed in as{" "}
            <span className="font-semibold text-[#1E293B]">{getRoleDisplayName(user)}</span> ({user?.email}).
          </p>
        </div>

        <div className="flex flex-col gap-2.5 pt-2">
          <Link to={homePath}>
            <Button className="w-full h-11 rounded-xl gap-2 text-sm font-semibold">
              <span>Return to My Portal</span>
              <ArrowRight size={16} />
            </Button>
          </Link>
          <button
            type="button"
            onClick={() => signOut(auth)}
            className="w-full h-10 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] hover:bg-slate-100 text-xs font-semibold text-[#475569] cursor-pointer"
          >
            Sign Out and Switch Account
          </button>
        </div>
      </div>
    </div>
  );
}

function ProtectedRoute({
  user,
  realSuper = false,
  role,
  children,
  isSuperReq = false,
}: {
  user: any;
  realSuper?: boolean;
  role: string;
  children: React.ReactNode;
  isSuperReq?: boolean;
}) {
  if (auth.currentUser && (!user || (!realSuper && user.uid !== auth.currentUser.uid))) {
    return (
      <div className="h-screen w-screen flex flex-col items-center justify-center bg-[#212E61] text-white">
        <div className="w-12 h-12 border-4 border-[#CEA663] border-t-transparent rounded-full animate-spin mb-4"></div>
        <p className="text-xs font-semibold tracking-wider text-white/80">Verifying Clearance...</p>
      </div>
    );
  }

  if (!auth.currentUser) {
    if (role === "ADMIN") return <Navigate to={isSuperReq ? "/login/superadmin" : "/login/coordinator"} replace />;
    if (role === "HM" || role === "HEAD_MASTER") return <Navigate to="/login/head-master" replace />;
    if (role === "HR") return <Navigate to="/login/hr" replace />;
    if (role === "RN") return <Navigate to="/login/rn-supervisor" replace />;
    if (role === "CLIENT") return <Navigate to="/client-login" replace />;
    if (role === "ACADEMY_STUDENT") return <Navigate to="/login/student" replace />;
    if (role === "CONTENT_CREATOR") return <Navigate to="/login/creator" replace />;
    return <Navigate to="/login/caregiver" replace />;
  }

  const isUserSuper =
    realSuper ||
    user?.email?.toLowerCase().trim() === "princewill.iwuoha@gmail.com" ||
    user?.isSuper === true;
  const userRoleUpper = String(user?.role || "").toUpperCase().trim();

  if (role === "HM") {
    if (isUserSuper || userRoleUpper === "HM" || userRoleUpper === "HEAD_MASTER") return <>{children}</>;
    return <AccessRestrictedView user={user} requiredLabel="Academy Head Master (HM)" />;
  }

  if (isSuperReq) {
    if (!isUserSuper) {
      return <AccessRestrictedView user={user} requiredLabel="Super Admin" />;
    }
    return <>{children}</>;
  }

  if (role === "ACADEMY_STUDENT" && user?.needsProfile && !isUserSuper) {
    return <Navigate to="/dashboard/academy" replace />;
  }

  const isAllowedClientRole =
    role === "CLIENT" &&
    ["CLIENT", "PATIENT", "FAMILY_CARE_MANAGER", "CARE_RECIPIENT"].includes(userRoleUpper);

  if (
    isUserSuper &&
    ["HR", "RN", "HM", "HEAD_MASTER", "ADMIN", "CAREGIVER", "CLIENT", "ACADEMY_STUDENT", "CONTENT_CREATOR"].includes(role)
  ) {
    return <>{children}</>;
  }

  if (!user || (!isAllowedClientRole && userRoleUpper !== role)) {
    const requiredLabel =
      role === "HR"
        ? "HR & Compliance Manager"
        : role === "RN"
          ? "Registered Nurse Supervisor (RN)"
          : role === "CLIENT"
            ? "Client / Family"
            : role === "ACADEMY_STUDENT"
              ? "E-Academy Student"
              : role === "CONTENT_CREATOR"
                ? "Content Creator Partner"
                : role === "HM"
                  ? "Academy Head Master (HM)"
                  : role === "ADMIN"
                    ? "Branch Coordinator"
                    : "Caregiver";
    return <AccessRestrictedView user={user} requiredLabel={requiredLabel} />;
  }

  return <>{children}</>;
}

function AdminGateRoute({
  user,
  realSuper = false,
  isSuperReq = false,
  children,
}: {
  user: any;
  realSuper?: boolean;
  isSuperReq?: boolean;
  children: React.ReactNode;
}) {
  if (auth.currentUser && (!user || (!realSuper && user.uid !== auth.currentUser.uid))) {
    return (
      <div className="h-screen w-screen flex flex-col items-center justify-center bg-[#212E61] text-white">
        <div className="w-12 h-12 border-4 border-[#CEA663] border-t-transparent rounded-full animate-spin mb-4"></div>
        <p className="text-xs font-semibold tracking-wider text-white/80">Verifying Clearance...</p>
      </div>
    );
  }

  const isUserSuper =
    realSuper ||
    user?.email?.toLowerCase().trim() === "princewill.iwuoha@gmail.com" ||
    user?.isSuper === true;

  if (auth.currentUser && user && user.role !== "ADMIN" && !isUserSuper) {
    return (
      <AccessRestrictedView
        user={user}
        requiredLabel={isSuperReq ? "Super Admin" : "Branch Coordinator"}
      />
    );
  }

  if (auth.currentUser && user && isSuperReq && !isUserSuper) {
    return <AccessRestrictedView user={user} requiredLabel="Super Admin" />;
  }

  const isAuthorized = Boolean(
    auth.currentUser &&
      (isSuperReq ? isUserSuper : user?.role === "ADMIN" || isUserSuper)
  );

  if (!isAuthorized) {
    return <AdminLoginPage isSuper={isSuperReq} />;
  }

  return <>{children}</>;
}

function SuperAdminViewAsBar({
  viewAsUser,
  impersonatorUid,
  currentUser,
  onClearError,
}: {
  viewAsUser: any | null;
  impersonatorUid: string | null;
  currentUser: any;
  onClearError: (msg: string) => void;
}) {
  const navigate = useNavigate();

  if (viewAsUser) {
    return (
      <div className="fixed bottom-4 right-4 sm:bottom-6 sm:right-6 z-[999999] max-w-[calc(100vw-2rem)]">
        <div className="bg-[#212E61] border border-[#CEA663] rounded-2xl p-3.5 sm:p-4 shadow-xl flex flex-col sm:flex-row sm:items-center gap-3 max-w-lg">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-2.5 h-2.5 rounded-full bg-[#CEA663] shrink-0" />
            <div className="text-left font-sans min-w-0">
              <p className="text-xs font-bold text-[#F7F0E4]">
                Signed In As {getRoleLabelForViewAs(viewAsUser.role)}
              </p>
              <p className="text-xs font-medium text-white/85 mt-0.5 truncate max-w-[240px]">
                {viewAsUser.fullName || viewAsUser.email}
                {viewAsUser.email ? ` · ${viewAsUser.email}` : ""}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                clearSuperViewAs();
                navigate("/admin/superadmin/access");
              }}
              className="px-3 h-9 text-xs font-semibold rounded-xl border border-white/25 text-white hover:bg-white/10 transition-colors whitespace-nowrap cursor-pointer"
            >
              Switch User
            </button>
            <button
              type="button"
              onClick={() => {
                clearSuperViewAs();
                navigate("/admin/superadmin");
              }}
              className="px-3.5 h-9 text-xs font-bold rounded-xl bg-[#CEA663] text-[#212E61] hover:bg-[#b88f4d] transition-colors whitespace-nowrap cursor-pointer"
            >
              Return to Super Admin
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!impersonatorUid) return null;

  return (
    <div className="fixed bottom-4 right-4 sm:bottom-6 sm:right-6 z-[999999] max-w-[calc(100vw-2rem)]">
      <div className="bg-[#212E61] border border-[#CEA663] rounded-2xl p-4 shadow-xl flex flex-col sm:flex-row sm:items-center gap-4 max-w-md">
        <div className="flex items-center gap-3">
          <div className="w-2.5 h-2.5 rounded-full bg-[#CEA663] shrink-0" />
          <div className="text-left font-sans">
            <p className="text-xs font-bold text-[#F7F0E4]">Viewing Another Account</p>
            <p className="text-xs font-medium text-white/85 mt-0.5 max-w-[200px] truncate">
              {currentUser?.role || "Member"}: {currentUser?.email}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={async () => {
            try {
              const idToken = await auth.currentUser?.getIdToken().catch(() => null);
              const response = await fetch("/api/impersonate/reversal", {
                method: "POST",
                headers: {
                  "Content-Type": "application/json",
                  ...(idToken ? { Authorization: `Bearer ${idToken}` } : {}),
                },
                body: JSON.stringify({ originalUid: impersonatorUid }),
              });
              const result = await safeParseJson(response);
              if (result.error) throw new Error(result.error);

              localStorage.removeItem("vacs_original_admin_uid");
              localStorage.removeItem("vacs_original_admin_email");
              localStorage.removeItem("vacs_original_admin_name");

              const { signInWithCustomToken } = await import("firebase/auth");
              await signInWithCustomToken(auth, result.token);
              navigate("/admin/superadmin");
            } catch (err: any) {
              onClearError(err.message);
            }
          }}
          className="px-4 h-10 text-xs font-bold rounded-xl bg-[#CEA663] text-[#212E61] hover:bg-[#b88f4d] transition-colors whitespace-nowrap cursor-pointer"
        >
          Return to Admin
        </button>
      </div>
    </div>
  );
}

function SharedReferralsRoute({
  user,
  onLogout,
}: {
  user: any;
  onLogout: () => Promise<void> | void;
}) {
  if (auth.currentUser && (!user || user.uid !== auth.currentUser.uid)) {
    return (
      <div className="h-screen w-screen flex flex-col items-center justify-center bg-[#212E61] text-white">
        <div className="w-12 h-12 border-4 border-[#CEA663] border-t-transparent rounded-full animate-spin mb-4" />
        <p className="text-xs font-semibold tracking-wider text-white/80">Opening Referrals...</p>
      </div>
    );
  }

  if (!auth.currentUser || !user) {
    return <Navigate to="/portals" replace />;
  }

  const homePath = getHomePathForUser(user);
  const menuItems = [
    { path: homePath, label: "My Portal Home", mobileLabel: "Home", icon: LayoutDashboard },
    { path: "/dashboard/referrals", label: "Refer & Earn", mobileLabel: "Refer", icon: Gift },
  ];

  return (
    <DashboardLayout user={user} onLogout={onLogout} menuItems={menuItems}>
      <ReferralsDashboardPanel user={user} />
    </DashboardLayout>
  );
}

function StandaloneSuperAdminReferralsShell({
  user,
  onLogout,
}: {
  user: any;
  onLogout: () => Promise<void> | void;
}) {
  const menuItems = [
    { path: "/admin/superadmin", label: "Super Admin Home", mobileLabel: "Home", icon: LayoutDashboard },
    { path: "/superadmin/referrals", label: "Referrals & Payouts", mobileLabel: "Referrals", icon: Gift },
  ];
  return (
    <DashboardLayout user={user} onLogout={onLogout} menuItems={menuItems}>
      <SuperAdminReferralsPage user={user} />
    </DashboardLayout>
  );
}

export default function App() {
  const [user, setUser] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [viewAsUser, setViewAsUser] = useState<any>(() => readSuperViewAsUser());

  // Administrative session impersonation rollback storage indicators
  const [impersonatorUid, setImpersonatorUid] = useState<string | null>(null);
  const [impersonatorEmail, setImpersonatorEmail] = useState<string | null>(null);
  const [impersonatorName, setImpersonatorName] = useState<string | null>(null);

  // Two-Factor validation state
  const [is2faVerified, setIs2faVerified] = useState(false);
  const [twoFactorCode, setTwoFactorCode] = useState("");
  const [twoFactorError, setTwoFactorError] = useState("");
  const [verifying2fa, setVerifying2fa] = useState(false);
  const [mapsQuotaExceeded, setMapsQuotaExceeded] = useState(false);

  const isRealSuperAdmin = isRootSuperAdminUser(user);
  const activeViewAsUser = isRealSuperAdmin ? viewAsUser : null;
  const effectiveUser = activeViewAsUser
    ? {
        ...activeViewAsUser,
        uid: activeViewAsUser.uid || activeViewAsUser.id,
        id: activeViewAsUser.id || activeViewAsUser.uid,
        isSuper: false,
        isViewAs: true,
        viewAsBy: user?.email || "princewill.iwuoha@gmail.com",
      }
    : user;

  useEffect(() => {
    return subscribeSuperViewAs((profile) => {
      setViewAsUser(profile);
    });
  }, []);

  useEffect(() => {
    if (!loading && !isRealSuperAdmin && viewAsUser) {
      clearSuperViewAs();
    }
  }, [loading, isRealSuperAdmin, viewAsUser]);

  useEffect(() => {
    const onQuotaExceeded = () => setMapsQuotaExceeded(true);
    window.addEventListener("gmp-quota-exceeded", onQuotaExceeded);
    return () => window.removeEventListener("gmp-quota-exceeded", onQuotaExceeded);
  }, []);

  useEffect(() => {
    const checkImpersonation = () => {
      setImpersonatorUid(localStorage.getItem("vacs_original_admin_uid"));
      setImpersonatorEmail(localStorage.getItem("vacs_original_admin_email"));
      setImpersonatorName(localStorage.getItem("vacs_original_admin_name"));
    };
    checkImpersonation();
    
    // Check when user signs in or out, and on storage events
    window.addEventListener("storage", checkImpersonation);
    return () => window.removeEventListener("storage", checkImpersonation);
  }, [user]);

  useEffect(() => {
    if (!user || user.needsProfile || !user.uid) return;
    const storedRef = getStoredReferralAttribution()?.code || getStoredReferralAttribution()?.handle || undefined;
    let active = true;
    (async () => {
      const idToken = (await auth.currentUser?.getIdToken().catch(() => null)) || null;
      if (!active || !idToken) return;
      fetch("/api/referrals/ensure-profile", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          uid: user.uid,
          email: user.email,
          role: user.role,
          userType: user.userType,
          fullName: user.fullName || user.full_name || user.displayName,
          phone: user.phone || user.phoneNumber,
          address: user.address,
          bankInfo: user.bankInfo,
          username: user.usernameKey || user.username,
          referralCode: user.referralCode,
          referredByCode: user.referredByCode || user.referred_by_handle || storedRef,
        }),
      }).catch(() => {});
    })();
    return () => {
      active = false;
    };
  }, [user?.uid, user?.needsProfile, user?.role, user?.email, user?.fullName, user?.usernameKey, user?.referralCode]);

  useEffect(() => {
    const buildAppUser = (firebaseUser: any, profile?: Record<string, any> | null) => ({
      ...(profile || {}),
      uid: firebaseUser.uid,
      email: profile?.email || firebaseUser.email || "",
      displayName: profile?.displayName || profile?.fullName || firebaseUser.displayName || "",
      emailVerified: Boolean(firebaseUser.emailVerified),
    });

    const withTimeout = <T,>(promise: Promise<T>, ms: number): Promise<T> =>
      new Promise((resolve, reject) => {
        const timer = window.setTimeout(() => reject(new Error("timeout")), ms);
        promise.then(
          (val) => {
            window.clearTimeout(timer);
            resolve(val);
          },
          (err) => {
            window.clearTimeout(timer);
            reject(err);
          }
        );
      });

    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      if (firebaseUser) {
        // Evaluate session 2FA verified flag instantly
        const isVerifiedInSession = sessionStorage.getItem("vacs_2fa_verified_" + firebaseUser.uid) === "true";
        const isBeingImpersonated = !!localStorage.getItem("vacs_original_admin_uid");
        setIs2faVerified(isVerifiedInSession || isBeingImpersonated);

        // Fetch user profile from Firestore
        const normEmail = firebaseUser.email?.toLowerCase().trim() || "";
        try {
          const userRef = doc(db, "users", firebaseUser.uid);
          const userDoc = await withTimeout(getDoc(userRef), 10000);
          
          if (userDoc.exists()) {
            const data = userDoc.data();
            const autoDefaults = normEmail ? AUTO_USERS[normEmail] : undefined;
            const mergedData = autoDefaults
              ? {
                  ...autoDefaults,
                  ...data,
                  fullName:
                    !data.fullName ||
                    data.fullName === "Standard Caregiver (Test)" ||
                    data.fullName === "RN Supervisor (Test)"
                      ? autoDefaults.fullName
                      : data.fullName,
                }
              : data;

            if (normEmail === 'princewill.iwuoha@gmail.com') {
              const needsUpdate = data.role !== 'ADMIN' || data.isSuper !== true;
              if (needsUpdate) {
                try {
                  const { updateDoc } = await import("firebase/firestore");
                  await updateDoc(userRef, { role: 'ADMIN', isSuper: true });
                } catch (updateErr) {
                  console.warn("Could not auto-sync superadmin role in Firestore:", updateErr);
                }
              }
              setUser(buildAppUser(firebaseUser, { ...mergedData, role: 'ADMIN', isSuper: true }));
            } else if (normEmail === 'coordinator@vacs.test' && data.role !== 'ADMIN') {
              try {
                const { updateDoc } = await import("firebase/firestore");
                await updateDoc(userRef, { role: 'ADMIN' });
              } catch (updateErr) {
                console.warn("Could not auto-sync coordinator role in Firestore:", updateErr);
              }
              setUser(buildAppUser(firebaseUser, { ...mergedData, role: 'ADMIN' }));
            } else {
              const syncedProfile = await withTimeout(
                resolveAndSyncApprovedStaffOnSignIn(firebaseUser, mergedData),
                10000
              ).catch(() => mergedData);
              setUser(buildAppUser(firebaseUser, syncedProfile || mergedData));
            }
          } else {
            if (normEmail && AUTO_USERS[normEmail]) {
              const seedData: any = {
                uid: firebaseUser.uid,
                email: normEmail,
                ...AUTO_USERS[normEmail],
                ...(normEmail === 'princewill.iwuoha@gmail.com' ? { isSuper: true } : {}),
                createdAt: new Date().toISOString()
              };
              try {
                await setDoc(userRef, seedData);
              } catch (seedErr) {
                console.warn("Could not auto-seed user profile in Firestore:", seedErr);
              }
              setUser(buildAppUser(firebaseUser, seedData));
            } else {
              const recovered = await withTimeout(
                resolveAndSyncApprovedStaffOnSignIn(firebaseUser, null),
                10000
              ).catch(() => null);
              if (recovered) {
                setUser(buildAppUser(firebaseUser, recovered));
              } else {
                // User exists in Auth but has no approved profile yet
                setUser(buildAppUser(firebaseUser, { needsProfile: true }));
              }
            }
          }
        } catch (error) {
          console.error("Failed to fetch user profile in onAuthStateChanged:", error);
          if (normEmail === 'princewill.iwuoha@gmail.com') {
            setUser(buildAppUser(firebaseUser, { ...(AUTO_USERS[normEmail] || {}), role: 'ADMIN', isSuper: true }));
          } else if (normEmail && AUTO_USERS[normEmail]) {
            setUser(buildAppUser(firebaseUser, { ...AUTO_USERS[normEmail], isSuper: false }));
          } else {
            const recovered = await withTimeout(
              resolveAndSyncApprovedStaffOnSignIn(firebaseUser, null),
              8000
            ).catch(() => null);
            if (recovered) {
              setUser(buildAppUser(firebaseUser, recovered));
            } else {
              setUser(buildAppUser(firebaseUser, { needsProfile: true }));
            }
          }
        } finally {
          setLoading(false);
        }
      } else {
        setUser(null);
        setIs2faVerified(false);
        setLoading(false);
      }
    });

    return () => unsubscribe();
  }, []);

  const handleLogout = useCallback(async () => {
    // Clear dynamic session verified flag and any active Super Admin View-As override
    clearSuperViewAs();
    if (auth.currentUser) {
      sessionStorage.removeItem("vacs_2fa_verified_" + auth.currentUser.uid);
    }
    await signOut(auth);
    setUser(null);
    setViewAsUser(null);
    setIs2faVerified(false);
  }, []);

  const handleVerify2faLogin = async () => {
    if (!twoFactorCode) {
      setTwoFactorError("Please enter your 6-digit authenticator code or a backup code.");
      return;
    }
    const uid = auth.currentUser?.uid;
    if (!uid) return;

    setVerifying2fa(true);
    setTwoFactorError("");
    try {
      const response = await fetch("/api/auth/2fa/verify-login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId: uid,
          code: twoFactorCode.trim(),
          secret: user?.twoFactorSecret,
          backupCodes: user?.backupCodes || []
        })
      });
      const data = await safeParseJson(response);
      if (data.error) throw new Error(data.error);

      if (data.consumedBackup && Array.isArray(data.remainingBackupCodes)) {
        const { updateDoc } = await import("firebase/firestore");
        await updateDoc(doc(db, "users", uid), {
          uid,
          fullName: user?.fullName || user?.full_name || auth.currentUser?.email || "User",
          email: user?.email || auth.currentUser?.email,
          role: user?.role || "CAREGIVER",
          backupCodes: data.remainingBackupCodes
        });
      }

      sessionStorage.setItem("vacs_2fa_verified_" + uid, "true");
      setIs2faVerified(true);
      setTwoFactorCode("");
    } catch (err: any) {
      setTwoFactorError(err.message || "Incorrect code. Please verify and try again.");
    } finally {
      setVerifying2fa(false);
    }
  };

  if (loading) {
    return (
      <div className="h-screen w-screen flex flex-col items-center justify-center bg-[#212E61] text-white">
        <div className="w-10 h-10 border-4 border-[#CEA663] border-t-transparent rounded-full animate-spin mb-4"></div>
        <p className="text-xs font-semibold tracking-wide text-white/80">Opening VACS...</p>
      </div>
    );
  }

  // Intercept if account requires 2FA and has not completed verification
  if (user && user.twoFactorEnabled && !is2faVerified) {
    return (
      <div className="min-h-screen bg-[#F7F8FA] flex items-center justify-center p-4 sm:p-6 font-sans text-[#263044]">
        <div className="w-full max-w-md bg-white border border-[#E6EAF0] rounded-2xl p-6 sm:p-8 shadow-sm space-y-6">
          <div className="text-center space-y-3">
            <div className="w-14 h-14 rounded-2xl bg-[#FEF2F2] border border-[#FECACA] flex items-center justify-center text-[#991B1B] mx-auto">
              <ShieldAlert size={28} />
            </div>
            <div>
              <h2 className="text-xl font-bold text-[#212E61]">Two-Step Verification</h2>
              <p className="text-xs text-[#667085] mt-1">Enter your 6-digit security code to continue</p>
            </div>
          </div>

          {twoFactorError && (
            <div className="p-3.5 bg-[#FEF2F2] border border-[#FECACA] text-[#991B1B] text-xs font-semibold rounded-xl">
              {twoFactorError}
            </div>
          )}

          <div className="space-y-4">
            <p className="text-xs text-[#667085] text-center leading-relaxed">
              Your account is protected with two-step sign-in. Enter your 6-digit app code or a saved backup key.
            </p>

            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-[#212E61]">Verification Code</label>
              <input
                type="text"
                maxLength={20}
                placeholder="000000 or VACS-XXXX-XXXX"
                value={twoFactorCode}
                onChange={(e) => setTwoFactorCode(e.target.value)}
                className="w-full h-12 bg-[#F7F8FA] border border-[#E6EAF0] rounded-xl text-center text-sm font-bold tracking-widest uppercase outline-none focus:border-[#212E61] transition-colors text-[#263044] placeholder:text-[#667085]/50"
              />
            </div>

            <Button
              onClick={handleVerify2faLogin}
              disabled={verifying2fa}
              className="w-full h-11 text-sm font-semibold rounded-xl bg-[#212E61] text-white hover:bg-[#1A2550] border-none"
            >
              {verifying2fa ? "Checking Code..." : "Verify & Continue"}
            </Button>
          </div>

          <div className="border-t border-[#E6EAF0] pt-4 flex justify-between items-center text-xs">
            <span className="text-[#667085] font-medium truncate max-w-[210px]">{user.email}</span>
            <button
              onClick={handleLogout}
              className="font-semibold text-[#86602B] hover:underline cursor-pointer"
            >
              Sign Out
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Enforce first-login password change when user holds an auto-generated temporary password
  if (user && user.mustChangePassword === true && !user.needsProfile) {
    return (
      <ForcePasswordChangeScreen
        user={user}
        onCompleted={() =>
          setUser((prev: any) =>
            prev ? { ...prev, mustChangePassword: false } : prev
          )
        }
        onLogout={handleLogout}
      />
    );
  }

  return (
    <VacsDataProvider user={effectiveUser}>
      {mapsQuotaExceeded && (
        <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-amber-950 hover:text-amber-800"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
        </div>
      )}
      <BrowserRouter>
        <AutoLogoutManager user={user} onLogout={handleLogout} />
        <OfflineIndicator />
        <PersistentTeamCliqShell user={effectiveUser} loading={loading}>
        <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/new-owerri" element={<NewOwerriPage />} />
        <Route path="/about" element={<AboutPage />} />
        <Route path="/services" element={<ServicesPage />} />
        <Route path="/faq" element={<FAQPage />} />
        <Route path="/plans" element={<PricingPage />} />
        <Route path="/pricing" element={<Navigate to="/plans" replace />} />
        <Route path="/plan" element={<Navigate to="/plans" replace />} />
        <Route path="/care-plans" element={<Navigate to="/plans" replace />} />
        <Route path="/contact" element={<ContactPage />} />
        <Route path="/download" element={<DownloadAppPage />} />
        <Route path="/app" element={<Navigate to="/download" replace />} />
        <Route path="/whatsapp" element={<Navigate to="/download" replace />} />
        <Route path="/careers" element={<CareersPage />} />
        <Route path="/careers/apply" element={<ApplicationForm />} />
        <Route path="/apply" element={<ApplicationForm />} />
        <Route path="/r/:handle" element={<ReferralRedirectPage />} />
        <Route
          path="/signup"
          element={
            <SignupPage
              currentUser={user}
              onIdentityUpdated={(patch) =>
                setUser((prev: any) =>
                  prev
                    ? {
                        ...prev,
                        username: patch.username,
                        usernameKey: patch.usernameKey,
                        referralCode: patch.referralCode,
                        usernameSetupRequired: false,
                      }
                    : prev
                )
              }
            />
          }
        />
        <Route path="/enroll" element={<RegistrationPage />} />
        <Route path="/book" element={<RegistrationPage />} />
        <Route path="/register" element={<RegistrationPage />} />
        <Route
          path="/academy"
          element={<AcademyPortalPage user={user} onLogout={handleLogout} />}
        />
        <Route path="/privacy" element={<LegalPage mode="privacy" />} />
        <Route path="/terms" element={<LegalPage mode="terms" />} />
        <Route path="/verify-certificate" element={<VerifyCertificatePage />} />
        <Route path="/verify-id" element={<VerifyIdentityPage />} />
        <Route path="/verify-staff" element={<VerifyIdentityPage />} />
        <Route path="/verify-student" element={<VerifyIdentityPage />} />
        <Route path="/verify" element={<Navigate to="/verify-certificate" replace />} />

        {/* Dedicated Role-Locked Portals, Staff Login & Portal Gateway Directory */}
        <Route path="/portals" element={<PortalDirectoryPage />} />
        <Route path="/login" element={<PortalDirectoryPage />} />
        <Route
          path="/staff-login"
          element={<LoginPage staffOnly portalSlug="staff" currentUser={user} />}
        />
        <Route path="/login/caregiver" element={<LoginPage allowedRole={["CAREGIVER"]} portalSlug="caregiver" currentUser={user} />} />
        <Route path="/login/rn-supervisor" element={<LoginPage allowedRole={["RN"]} portalSlug="rn-supervisor" currentUser={user} />} />
        <Route path="/login/hr" element={<LoginPage allowedRole={["HR"]} portalSlug="hr" currentUser={user} />} />
        <Route path="/login/student" element={<LoginPage allowedRole={["ACADEMY_STUDENT"]} portalSlug="student" currentUser={user} />} />
        <Route path="/login/creator" element={<LoginPage allowedRole={["CONTENT_CREATOR"]} portalSlug="creator" currentUser={user} />} />
        <Route path="/login/head-master" element={<AdminLoginPage isHM={true} />} />
        <Route path="/login/headmaster" element={<Navigate to="/login/head-master" replace />} />
        <Route path="/login/hm" element={<Navigate to="/login/head-master" replace />} />
        <Route path="/hm-portal/*" element={<ProtectedRoute user={effectiveUser} realSuper={isRealSuperAdmin} role="HM"><HeadMasterDashboard user={effectiveUser} onLogout={handleLogout} /></ProtectedRoute>} />
        <Route path="/hm/*" element={<ProtectedRoute user={effectiveUser} realSuper={isRealSuperAdmin} role="HM"><HeadMasterDashboard user={effectiveUser} onLogout={handleLogout} /></ProtectedRoute>} />
        <Route
          path="/login/coordinator"
          element={
            <AdminGateRoute user={user} isSuperReq={false}>
              <Navigate to="/admin/coordinator" replace />
            </AdminGateRoute>
          }
        />
        <Route
          path="/login/superadmin"
          element={
            <AdminGateRoute user={user} isSuperReq={true}>
              <Navigate to="/admin/superadmin" replace />
            </AdminGateRoute>
          }
        />
        <Route
          path="/staff-portal"
          element={
            <Navigate
              to={!user ? "/staff-login" : getHomePathForUser(user)}
              replace
            />
          }
        />
        <Route path="/staff-interface" element={<Navigate to="/staff-portal" replace />} />
        <Route path="/client-login" element={<LoginPage allowedRole={["CLIENT"]} portalSlug="client" currentUser={user} />} />
        <Route path="/register/caregiver" element={<Navigate to="/careers/apply?role=PCA" replace />} />
        <Route path="/register/rn" element={<Navigate to="/careers/apply?role=RN" replace />} />
        <Route path="/register/client" element={<Navigate to="/enroll" replace />} />
        <Route path="/register/:role" element={<RegistrationPage />} />

        {/* Unified /admin Entry Redirect */}
        <Route
          path="/admin"
          element={
            <Navigate
              to={auth.currentUser && user ? getHomePathForUser(user) : "/staff-login"}
              replace
            />
          }
        />

        {/* Super Admin Routes (/admin/superadmin/*) */}
        <Route
          path="/admin/superadmin/*"
          element={
            <AdminGateRoute user={user} realSuper={isRealSuperAdmin} isSuperReq={true}>
              <SuperAdminDashboard user={user} onLogout={handleLogout} />
            </AdminGateRoute>
          }
        />

        {/* Head Master Academy Routes (/admin/hm/*) */}
        <Route
          path="/admin/hm/*"
          element={
            <ProtectedRoute user={effectiveUser} realSuper={isRealSuperAdmin} role="HM">
              <HeadMasterDashboard user={effectiveUser} onLogout={handleLogout} />
            </ProtectedRoute>
          }
        />

        {/* Branch Coordinator Routes (/admin/coordinator/*) */}
        <Route
          path="/admin/coordinator/*"
          element={
            <AdminGateRoute user={effectiveUser} realSuper={isRealSuperAdmin} isSuperReq={false}>
              <AdminDashboard user={effectiveUser} onLogout={handleLogout} />
            </AdminGateRoute>
          }
        />

        {/* HR & Compliance Manager Routes (/admin/hr/*) */}
        <Route
          path="/admin/hr/*"
          element={
            <ProtectedRoute user={effectiveUser} realSuper={isRealSuperAdmin} role="HR">
              <HRDashboard user={effectiveUser} onLogout={handleLogout} />
            </ProtectedRoute>
          }
        />

        {/* Registered Nurse Supervisor Routes (/admin/rn/* and /admin/rm/*) */}
        <Route
          path="/admin/rm/*"
          element={
            <ProtectedRoute user={effectiveUser} realSuper={isRealSuperAdmin} role="RN">
              <RNDashboard user={effectiveUser} onLogout={handleLogout} />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/rn/*"
          element={
            <ProtectedRoute user={effectiveUser} realSuper={isRealSuperAdmin} role="RN">
              <RNDashboard user={effectiveUser} onLogout={handleLogout} />
            </ProtectedRoute>
          }
        />
        <Route path="/hr/*" element={<Navigate to="/admin/hr" replace />} />
        <Route path="/hr" element={<Navigate to="/admin/hr" replace />} />

        {/* Caregiver Routes (/portal/caregiver/* canonical + /admin/caregiver/* alias) */}
        <Route
          path="/portal/caregiver/*"
          element={
            <ProtectedRoute user={effectiveUser} realSuper={isRealSuperAdmin} role="CAREGIVER">
              <CaregiverDashboard user={effectiveUser} onLogout={handleLogout} />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/caregiver/*"
          element={
            <ProtectedRoute user={effectiveUser} realSuper={isRealSuperAdmin} role="CAREGIVER">
              <CaregiverDashboard user={effectiveUser} onLogout={handleLogout} />
            </ProtectedRoute>
          }
        />

        {/* Super Admin Direct Referral Control Center (placed BEFORE /superadmin/* wildcard) */}
        <Route
          path="/superadmin/referrals"
          element={
            <AdminGateRoute user={user} isSuperReq={true}>
              <StandaloneSuperAdminReferralsShell user={user} onLogout={handleLogout} />
            </AdminGateRoute>
          }
        />

        {/* Legacy Staff Route Redirects */}
        <Route path="/superadmin/email-center" element={<Navigate to="/admin/superadmin/email-center" replace />} />
        <Route path="/superadmin/*" element={<Navigate to="/admin/superadmin" replace />} />
        <Route path="/superadmin" element={<Navigate to="/admin/superadmin" replace />} />
        <Route path="/rn/*" element={<Navigate to="/admin/rm" replace />} />
        <Route path="/rn" element={<Navigate to="/admin/rm" replace />} />
        <Route path="/RN/*" element={<Navigate to="/admin/rm" replace />} />
        <Route path="/RN" element={<Navigate to="/admin/rm" replace />} />
        {/* Unified VACS Training Academy Schooling System (Staff + Students) */}
        <Route
          path="/dashboard/academy"
          element={<AcademyPortalPage user={user} onLogout={handleLogout} />}
        />
        <Route
          path="/academy-login"
          element={<AcademyPortalPage user={user} onLogout={handleLogout} />}
        />

        {/* Shared Authenticated Referrals View (Client, Caregiver, Public Student) */}
        <Route
          path="/dashboard/referrals"
          element={<SharedReferralsRoute user={user} onLogout={handleLogout} />}
        />

        <Route path="/coordinator/*" element={<Navigate to="/admin/coordinator" replace />} />
        <Route path="/coordinator" element={<Navigate to="/admin/coordinator" replace />} />
        <Route path="/dashboard/coordinator/*" element={<Navigate to="/admin/coordinator" replace />} />
        <Route path="/dashboard/coordinator" element={<Navigate to="/admin/coordinator" replace />} />
        <Route path="/dashboard/caregiver/*" element={<Navigate to="/portal/caregiver" replace />} />
        <Route path="/dashboard/caregiver" element={<Navigate to="/portal/caregiver" replace />} />
        <Route path="/dashboard/rn/*" element={<Navigate to="/admin/rm" replace />} />
        <Route path="/dashboard/rn" element={<Navigate to="/admin/rm" replace />} />
        <Route path="/dashboard/hr/*" element={<Navigate to="/admin/hr" replace />} />
        <Route path="/dashboard/hr" element={<Navigate to="/admin/hr" replace />} />
        <Route path="/dashboard/superadmin/*" element={<Navigate to="/admin/superadmin" replace />} />
        <Route path="/dashboard/superadmin" element={<Navigate to="/admin/superadmin" replace />} />
        <Route path="/dashboard/client/*" element={<Navigate to="/portal/client" replace />} />
        <Route path="/dashboard/client" element={<Navigate to="/portal/client" replace />} />
        <Route path="/caregiver/*" element={<Navigate to="/portal/caregiver" replace />} />
        <Route path="/caregiver" element={<Navigate to="/portal/caregiver" replace />} />
        <Route
          path="/dashboard/*"
          element={
            <Navigate
              to={auth.currentUser && user ? getHomePathForUser(user) : "/portal/caregiver"}
              replace
            />
          }
        />
        <Route
          path="/dashboard"
          element={
            <Navigate
              to={auth.currentUser && user ? getHomePathForUser(user) : "/portal/caregiver"}
              replace
            />
          }
        />
        <Route path="/branch-gate/*" element={<Navigate to="/admin/coordinator" replace />} />
        <Route path="/branch-gate" element={<Navigate to="/admin/coordinator" replace />} />
        <Route path="/vacs-control-gate/*" element={<Navigate to="/admin/coordinator" replace />} />
        <Route path="/vacs-control-gate" element={<Navigate to="/admin/coordinator" replace />} />

        {/* Fallback for unknown /admin/* subpaths: lock to user's own dashboard or staff login */}
        <Route
          path="/admin/*"
          element={
            <Navigate
              to={auth.currentUser && user ? getHomePathForUser(user) : "/staff-login"}
              replace
            />
          }
        />

        {/* E-Academy Student Portal (/portal/student/* canonical + /student/* alias) */}
        <Route
          path="/portal/student/*"
          element={
            <ProtectedRoute user={effectiveUser} realSuper={isRealSuperAdmin} role="ACADEMY_STUDENT">
              <StudentDashboard user={effectiveUser} onLogout={handleLogout} />
            </ProtectedRoute>
          }
        />
        <Route path="/student/*" element={<Navigate to="/portal/student" replace />} />
        <Route path="/student" element={<Navigate to="/portal/student" replace />} />

        {/* Content Creator Program Portal (/portal/creator/* — strict read-only partner view) */}
        <Route
          path="/portal/creator/*"
          element={
            <ProtectedRoute user={effectiveUser} realSuper={isRealSuperAdmin} role="CONTENT_CREATOR">
              <ContentCreatorDashboard user={effectiveUser} onLogout={handleLogout} />
            </ProtectedRoute>
          }
        />
        <Route path="/creator/*" element={<Navigate to="/portal/creator" replace />} />
        <Route path="/creator" element={<Navigate to="/portal/creator" replace />} />

        {/* Clients & Families (/portal/client/* canonical + /client/* alias) */}
        <Route
          path="/portal/client/*"
          element={
            <ProtectedRoute user={effectiveUser} realSuper={isRealSuperAdmin} role="CLIENT">
              <ClientDashboard user={effectiveUser} onLogout={handleLogout} />
            </ProtectedRoute>
          }
        />
        <Route
          path="/client/*"
          element={
            <ProtectedRoute user={effectiveUser} realSuper={isRealSuperAdmin} role="CLIENT">
              <ClientDashboard user={effectiveUser} onLogout={handleLogout} />
            </ProtectedRoute>
          }
        />
        
        {/* Fallback for profile creation */}
        {user?.needsProfile ? (
           <Route
             path="*"
             element={
               <Navigate
                 to={user.role === "CLIENT" ? "/enroll" : `/careers/apply?role=${user.role || "PCA"}`}
                 replace
               />
             }
           />
        ) : (
           /* 404 - Page Not Found */
           <Route path="*" element={<NotFound />} />
        )}
      </Routes>
      </PersistentTeamCliqShell>
      
      {/* Super Admin View Return Toolbar (passwordless View-As or legacy impersonation) */}
      <SuperAdminViewAsBar
        viewAsUser={activeViewAsUser}
        impersonatorUid={impersonatorUid}
        currentUser={effectiveUser}
        onClearError={setTwoFactorError}
      />
      </BrowserRouter>
    </VacsDataProvider>
  );
}
