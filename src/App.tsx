/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import React, { useState, useEffect } from "react";
import { auth, db, handleFirestoreError, OperationType } from "./lib/firebase";
import { onAuthStateChanged, signOut } from "firebase/auth";
import { doc, getDoc, setDoc } from "firebase/firestore";
import { ShieldAlert } from "lucide-react";
import { Button } from "./components/ui/Button";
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
import PlanIntroPage from "./pages/public/PlanIntroPage";
import AdminDashboard from "./pages/admin/AdminDashboard";
import SuperAdminDashboard from "./pages/superadmin/SuperAdminDashboard";
import AdminLoginPage from "./pages/public/AdminLoginPage";
import PortalDirectoryPage from "./pages/public/PortalDirectoryPage";
import NotFound from "./pages/public/NotFound";
import RNDashboard from "./pages/rn/RNDashboard";
import CaregiverDashboard from "./pages/caregiver/CaregiverDashboard";
import ClientDashboard from "./pages/client/ClientDashboard";
import LegalPage from "./pages/public/LegalPage";

import { AUTO_USERS } from "./lib/autoUsers";

function getHomePathForUser(user: any): string {
  if (!user) return "/portals";
  const isUserSuper =
    user?.email?.toLowerCase().trim() === "princewill.iwuoha@gmail.com" ||
    user?.isSuper === true;
  if (isUserSuper) return "/superadmin";
  if (user.role === "ADMIN") return "/admin";
  if (user.role === "RN") return "/rn";
  if (user.role === "CLIENT") return "/client";
  return "/caregiver";
}

function ProtectedRoute({
  user,
  role,
  children,
  isSuperReq = false,
}: {
  user: any;
  role: string;
  children: React.ReactNode;
  isSuperReq?: boolean;
}) {
  if (auth.currentUser && (!user || user.uid !== auth.currentUser.uid)) {
    return (
      <div className="h-screen w-screen flex flex-col items-center justify-center bg-slate-950 text-white">
        <div className="w-12 h-12 border-4 border-blue-600 border-t-transparent rounded-full animate-spin mb-4"></div>
        <p className="text-[10px] font-black uppercase tracking-[0.4em] opacity-40">Verifying Clearance...</p>
      </div>
    );
  }

  // If no session exists, redirect to the dedicated role login portal
  if (!auth.currentUser) {
    if (role === "ADMIN") return <Navigate to={isSuperReq ? "/login/superadmin" : "/login/coordinator"} replace />;
    if (role === "RN") return <Navigate to="/login/rn-supervisor" replace />;
    if (role === "CLIENT") return <Navigate to="/client-login" replace />;
    return <Navigate to="/login/caregiver" replace />;
  }

  const isUserSuper =
    user?.email?.toLowerCase().trim() === "princewill.iwuoha@gmail.com" ||
    user?.isSuper === true;

  // Strict boundary: non-Super-Admin users hitting an unauthorized portal are locked back to their own portal
  if (user && user.role !== role && !isUserSuper) {
    return <Navigate to={getHomePathForUser(user)} replace />;
  }

  if (isSuperReq && !isUserSuper) {
    return <Navigate to={getHomePathForUser(user)} replace />;
  }

  return <>{children}</>;
}

function AdminGateRoute({
  user,
  isSuperReq = false,
  children,
}: {
  user: any;
  isSuperReq?: boolean;
  children: React.ReactNode;
}) {
  if (auth.currentUser && (!user || user.uid !== auth.currentUser.uid)) {
    return (
      <div className="h-screen w-screen flex flex-col items-center justify-center bg-slate-950 text-white">
        <div className="w-12 h-12 border-4 border-blue-600 border-t-transparent rounded-full animate-spin mb-4"></div>
        <p className="text-[10px] font-black uppercase tracking-[0.4em] opacity-40">Verifying Clearance...</p>
      </div>
    );
  }

  const isUserSuper =
    user?.email?.toLowerCase().trim() === "princewill.iwuoha@gmail.com" ||
    user?.isSuper === true;

  // If signed in as Caregiver, RN, or Client, strictly redirect to their own portal
  if (auth.currentUser && user && user.role !== "ADMIN" && !isUserSuper) {
    return <Navigate to={getHomePathForUser(user)} replace />;
  }

  // If signed in as Branch Coordinator hitting Super Admin route, strictly keep inside /admin
  if (auth.currentUser && user && isSuperReq && !isUserSuper) {
    return <Navigate to="/admin" replace />;
  }

  const isAuthorized = Boolean(
    auth.currentUser &&
      (user?.role === "ADMIN" || isUserSuper) &&
      (!isSuperReq || isUserSuper)
  );

  if (!isAuthorized) {
    return <AdminLoginPage isSuper={isSuperReq} />;
  }

  return <>{children}</>;
}

export default function App() {
  const [user, setUser] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  // Administrative session impersonation rollback storage indicators
  const [impersonatorUid, setImpersonatorUid] = useState<string | null>(null);
  const [impersonatorEmail, setImpersonatorEmail] = useState<string | null>(null);
  const [impersonatorName, setImpersonatorName] = useState<string | null>(null);

  // Two-Factor validation state
  const [is2faVerified, setIs2faVerified] = useState(false);
  const [twoFactorCode, setTwoFactorCode] = useState("");
  const [twoFactorError, setTwoFactorError] = useState("");
  const [verifying2fa, setVerifying2fa] = useState(false);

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
          const userDoc = await getDoc(userRef);
          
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
              setUser({ ...firebaseUser, ...mergedData, role: 'ADMIN', isSuper: true });
            } else if (normEmail === 'coordinator@vacs.test' && data.role !== 'ADMIN') {
              try {
                const { updateDoc } = await import("firebase/firestore");
                await updateDoc(userRef, { role: 'ADMIN' });
              } catch (updateErr) {
                console.warn("Could not auto-sync coordinator role in Firestore:", updateErr);
              }
              setUser({ ...firebaseUser, ...mergedData, role: 'ADMIN' });
            } else {
              setUser({ ...firebaseUser, ...mergedData });
            }
          } else {
            if (normEmail && AUTO_USERS[normEmail]) {
              const seedData = {
                uid: firebaseUser.uid,
                email: normEmail,
                ...AUTO_USERS[normEmail],
                isSuper: normEmail === 'princewill.iwuoha@gmail.com',
                createdAt: new Date().toISOString()
              };
              try {
                await setDoc(userRef, seedData);
              } catch (seedErr) {
                console.warn("Could not auto-seed user profile in Firestore:", seedErr);
              }
              setUser({ ...firebaseUser, ...seedData });
            } else {
              // User exists in Auth but not in Firestore - might be registering
              setUser({ ...firebaseUser, needsProfile: true });
            }
          }
        } catch (error) {
          console.error("Failed to fetch user profile in onAuthStateChanged:", error);
          if (normEmail === 'princewill.iwuoha@gmail.com') {
            setUser({ ...firebaseUser, ...(AUTO_USERS[normEmail] || {}), role: 'ADMIN', isSuper: true });
          } else if (normEmail && AUTO_USERS[normEmail]) {
            setUser({ ...firebaseUser, ...AUTO_USERS[normEmail], isSuper: false });
          } else {
            setUser({ ...firebaseUser, needsProfile: true });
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

  const handleLogout = async () => {
    // Clear dynamic session verified flag
    if (auth.currentUser) {
      sessionStorage.removeItem("vacs_2fa_verified_" + auth.currentUser.uid);
    }
    await signOut(auth);
    setUser(null);
    setIs2faVerified(false);
  };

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
      const data = await response.json();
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

  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/about" element={<AboutPage />} />
        <Route path="/services" element={<ServicesPage />} />
        <Route path="/faq" element={<FAQPage />} />
        <Route path="/plans" element={<PricingPage />} />
        <Route path="/plan" element={<PlanIntroPage />} />
        <Route path="/contact" element={<ContactPage />} />
        <Route path="/careers" element={<CareersPage />} />
        <Route path="/careers/apply" element={<ApplicationForm />} />
        <Route path="/apply" element={<ApplicationForm />} />
        <Route path="/enroll" element={<RegistrationPage />} />
        <Route path="/privacy" element={<LegalPage mode="privacy" />} />
        <Route path="/terms" element={<LegalPage mode="terms" />} />

        {/* Dedicated Role-Locked Portals & Portal Gateway Directory */}
        <Route path="/portals" element={<PortalDirectoryPage />} />
        <Route path="/login" element={<PortalDirectoryPage />} />
        <Route path="/staff-login" element={<PortalDirectoryPage />} />
        <Route path="/login/caregiver" element={<LoginPage allowedRole={["CAREGIVER"]} portalSlug="caregiver" />} />
        <Route path="/login/rn-supervisor" element={<LoginPage allowedRole={["RN"]} portalSlug="rn-supervisor" />} />
        <Route
          path="/login/coordinator"
          element={
            <AdminGateRoute user={user} isSuperReq={false}>
              <Navigate to="/admin" replace />
            </AdminGateRoute>
          }
        />
        <Route
          path="/login/superadmin"
          element={
            <AdminGateRoute user={user} isSuperReq={true}>
              <Navigate to="/superadmin" replace />
            </AdminGateRoute>
          }
        />
        <Route
          path="/staff-portal"
          element={
            <Navigate
              to={
                !user
                  ? "/portals"
                  : getHomePathForUser(user)
              }
              replace
            />
          }
        />
        <Route path="/staff-interface" element={<Navigate to="/staff-portal" replace />} />
        <Route path="/client-login" element={<LoginPage allowedRole={["CLIENT"]} portalSlug="client" />} />
        <Route path="/register/caregiver" element={<Navigate to="/careers/apply?role=HCA" replace />} />
        <Route path="/register/rn" element={<Navigate to="/careers/apply?role=RN" replace />} />
        <Route path="/register/client" element={<Navigate to="/enroll" replace />} />
        <Route path="/register/:role" element={<RegistrationPage />} />
        
        {/* Sovereign Super Admin Gateways */}
        <Route 
          path="/superadmin/*" 
          element={
            <AdminGateRoute user={user} isSuperReq={true}>
              <SuperAdminDashboard user={user} onLogout={handleLogout} />
            </AdminGateRoute>
          } 
        />

        {/* Branch Coordinator (Admin) Gateways */}
        <Route 
          path="/admin/*" 
          element={
            <AdminGateRoute user={user} isSuperReq={false}>
              <AdminDashboard user={user} onLogout={handleLogout} />
            </AdminGateRoute>
          } 
        />

        {/* Decommissioned / Legacy Admin Gateway Redirects */}
        <Route path="/branch-gate/*" element={<Navigate to="/admin" replace />} />
        <Route path="/branch-gate" element={<Navigate to="/admin" replace />} />
        <Route path="/vacs-control-gate/*" element={<Navigate to="/admin" replace />} />
        <Route path="/vacs-control-gate" element={<Navigate to="/admin" replace />} />

        {/* Registered Nurse Gateways (supports both casing as requested) */}
        <Route 
          path="/rn/*" 
          element={
            <ProtectedRoute user={user} role="RN">
              <RNDashboard user={user} onLogout={handleLogout} />
            </ProtectedRoute>
          } 
        />
        <Route 
          path="/RN/*" 
          element={
            <ProtectedRoute user={user} role="RN">
              <RNDashboard user={user} onLogout={handleLogout} />
            </ProtectedRoute>
          } 
        />

        {/* Caregivers & Home Care Aides */}
        <Route 
          path="/caregiver/*" 
          element={
            <ProtectedRoute user={user} role="CAREGIVER">
              <CaregiverDashboard user={user} onLogout={handleLogout} />
            </ProtectedRoute>
          } 
        />
        <Route 
          path="/dashboard/*" 
          element={
            <ProtectedRoute user={user} role="CAREGIVER">
              <CaregiverDashboard user={user} onLogout={handleLogout} />
            </ProtectedRoute>
          } 
        />

        {/* Clients & Families */}
        <Route 
          path="/client/*" 
          element={
            <ProtectedRoute user={user} role="CLIENT">
              <ClientDashboard user={user} onLogout={handleLogout} />
            </ProtectedRoute>
          } 
        />
        
        {/* Fallback for profile creation */}
        {user?.needsProfile ? (
           <Route
             path="*"
             element={
               <Navigate
                 to={user.role === "CLIENT" ? "/enroll" : `/careers/apply?role=${user.role || "HCA"}`}
                 replace
               />
             }
           />
        ) : (
           /* 404 - Page Not Found */
           <Route path="*" element={<NotFound />} />
        )}
      </Routes>
      
      {/* Super Admin View Return Toolbar */}
      {impersonatorUid && (
        <div className="fixed bottom-6 right-6 z-[999999]">
          <div className="bg-[#212E61] border border-[#CEA663] rounded-2xl p-4 sm:p-5 shadow-xl flex flex-col sm:flex-row sm:items-center gap-4 max-w-md">
            <div className="flex items-center gap-3">
              <div className="w-2.5 h-2.5 rounded-full bg-[#CEA663] shrink-0" />
              <div className="text-left font-sans">
                <p className="text-xs font-bold text-[#F7F0E4]">Viewing Another Account</p>
                <p className="text-xs font-medium text-white/85 mt-0.5 max-w-[200px] truncate">
                  {user?.role || "Member"}: {user?.email}
                </p>
              </div>
            </div>
            
            <button
              onClick={async () => {
                try {
                  const response = await fetch("/api/impersonate/reversal", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ originalUid: impersonatorUid })
                  });
                  const result = await response.json();
                  if (result.error) throw new Error(result.error);

                  localStorage.removeItem("vacs_original_admin_uid");
                  localStorage.removeItem("vacs_original_admin_email");
                  localStorage.removeItem("vacs_original_admin_name");

                  const { signInWithCustomToken } = await import("firebase/auth");
                  await signInWithCustomToken(auth, result.token);
                  window.location.href = "/";
                } catch (err: any) {
                  setTwoFactorError(err.message);
                }
              }}
              className="px-4 h-10 text-xs font-bold rounded-xl bg-[#CEA663] text-[#212E61] hover:bg-[#b88f4d] transition-colors whitespace-nowrap cursor-pointer"
            >
              Return to Admin
            </button>
          </div>
        </div>
      )}
    </BrowserRouter>
  );
}
