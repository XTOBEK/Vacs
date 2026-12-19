import React, { useState } from "react";
import { Eye, EyeOff, KeyRound, Lock, ShieldCheck } from "lucide-react";
import {
  EmailAuthProvider,
  reauthenticateWithCredential,
  updatePassword,
} from "firebase/auth";
import { addDoc, collection, doc, setDoc } from "firebase/firestore";
import { auth, db } from "../../lib/firebase";
import { getAuthenticatedHeaders } from "../../lib/rbac";
import { Button } from "../ui/Button";
import Logo from "../ui/Logo";

interface ForcePasswordChangeScreenProps {
  user: any;
  onCompleted: () => void;
  onLogout: () => Promise<void> | void;
}

export function ForcePasswordChangeScreen({
  user,
  onCompleted,
  onLogout,
}: ForcePasswordChangeScreenProps) {
  const [tempPassword, setTempPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [needsTempReauth, setNeedsTempReauth] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    if (newPassword.length < 8) {
      setError("Please pick a new password with at least 8 characters.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setError("The two passwords do not match. Please check and try again.");
      return;
    }
    if (tempPassword && newPassword === tempPassword) {
      setError("Please choose a brand-new password instead of your temporary password.");
      return;
    }

    const fbUser = auth.currentUser;
    if (!fbUser) {
      setError("Your sign-in session expired. Please sign in again.");
      return;
    }

    setSaving(true);
    try {
      if (needsTempReauth || tempPassword.trim()) {
        const email = fbUser.email || user?.email || "";
        if (!email || !tempPassword.trim()) {
          setNeedsTempReauth(true);
          setError("Enter your current temporary password to confirm this change.");
          setSaving(false);
          return;
        }
        const cred = EmailAuthProvider.credential(email, tempPassword.trim());
        await reauthenticateWithCredential(fbUser, cred);
      }

      await updatePassword(fbUser, newPassword);

      const nowIso = new Date().toISOString();
      await setDoc(
        doc(db, "users", fbUser.uid),
        {
          uid: fbUser.uid,
          email: fbUser.email || user?.email,
          role: user?.role || "CLIENT",
          mustChangePassword: false,
          passwordChangedAtIso: nowIso,
          updatedAt: nowIso,
        },
        { merge: true }
      );

      try {
        await addDoc(collection(db, "notifications"), {
          userId: fbUser.uid,
          type: "SECURITY_UPDATE",
          title: "New Password Saved",
          message: "Your personal password is set. Your VACS Care Portal is now ready.",
          text: "Your personal password is set. Your VACS Care Portal is now ready.",
          branchId: user?.branchId || "owerri",
          read: false,
          createdAt: nowIso,
        });
      } catch {
        // non-blocking notification write
      }

      try {
        const headers = await getAuthenticatedHeaders();
        await fetch("/api/auth/mark-password-changed", {
          method: "POST",
          headers,
          body: JSON.stringify({
            reason: "First-login temporary password updated",
            role: user?.isSuper ? "SUPERADMIN" : user?.role,
          }),
        });
      } catch {
        // non-blocking server sync
      }

      onCompleted();
    } catch (err: any) {
      if (err?.code === "auth/requires-recent-login") {
        setNeedsTempReauth(true);
        setError("For your safety, please enter your temporary password below to confirm.");
      } else if (err?.code === "auth/wrong-password" || err?.code === "auth/invalid-credential") {
        setError("That temporary password did not match. Please check the email we sent you.");
      } else if (err?.code === "auth/weak-password") {
        setError("Please choose a stronger password with letters and numbers.");
      } else {
        setError(err?.message || "Could not update your password right now. Please try again.");
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F7F8FA] flex items-center justify-center p-4 sm:p-6 font-sans text-[#263044]">
      <div className="w-full max-w-md bg-white border border-[#E6EAF0] rounded-2xl p-6 sm:p-8 shadow-sm space-y-6">
        <div className="text-center space-y-3">
          <div className="flex justify-center">
            <Logo size="md" />
          </div>
          <div className="w-12 h-12 rounded-2xl bg-[#EEF6F6] border border-[#A3C7CF] flex items-center justify-center text-[#212E61] mx-auto">
            <KeyRound size={22} />
          </div>
          <div>
            <h1 className="text-xl font-bold text-[#212E61]">Create Your New Password</h1>
            <p className="text-xs text-[#667085] mt-1 leading-relaxed">
              Welcome{user?.fullName ? `, ${user.fullName.split(" ")[0]}` : ""}. Please replace your temporary password before opening your portal.
            </p>
            {user?.username && (
              <p className="text-xs font-semibold text-[#86602B] mt-1">
                Username: @{user.username}
              </p>
            )}
          </div>
        </div>

        {error && (
          <div className="p-3.5 bg-[#FEF2F2] border border-[#FECACA] text-[#991B1B] text-xs font-semibold rounded-xl">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {needsTempReauth && (
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-[#212E61]">
                Current Temporary Password
              </label>
              <input
                type="password"
                required
                value={tempPassword}
                onChange={(e) => setTempPassword(e.target.value)}
                placeholder="Enter the password from your email"
                className="w-full h-11 px-3.5 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-sm outline-none focus:border-[#212E61]"
              />
            </div>
          )}

          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-[#212E61]">New Password</label>
            <div className="relative">
              <input
                type={showNew ? "text" : "password"}
                required
                minLength={8}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="At least 8 characters"
                className="w-full h-11 pl-3.5 pr-11 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-sm outline-none focus:border-[#212E61]"
              />
              <button
                type="button"
                onClick={() => setShowNew((prev) => !prev)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-[#667085] hover:text-[#212E61]"
                aria-label="Toggle password visibility"
              >
                {showNew ? <EyeOff size={17} /> : <Eye size={17} />}
              </button>
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-[#212E61]">
              Confirm New Password
            </label>
            <div className="relative">
              <input
                type={showConfirm ? "text" : "password"}
                required
                minLength={8}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Type your new password again"
                className="w-full h-11 pl-3.5 pr-11 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-sm outline-none focus:border-[#212E61]"
              />
              <button
                type="button"
                onClick={() => setShowConfirm((prev) => !prev)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-[#667085] hover:text-[#212E61]"
                aria-label="Toggle confirm password visibility"
              >
                {showConfirm ? <EyeOff size={17} /> : <Eye size={17} />}
              </button>
            </div>
          </div>

          <div className="p-3 rounded-xl bg-[#EEF6F6] border border-[#A3C7CF]/60 flex items-center gap-2.5 text-xs text-[#212E61]">
            <ShieldCheck size={16} className="shrink-0 text-[#065F46]" />
            <span>Use at least 8 characters with letters and numbers so your account stays private.</span>
          </div>

          <Button
            type="submit"
            disabled={saving}
            className="w-full h-11 text-sm font-semibold rounded-xl bg-[#212E61] text-white hover:bg-[#1A2550]"
          >
            <Lock size={15} />
            <span>{saving ? "Saving New Password..." : "Save Password & Open Portal"}</span>
          </Button>
        </form>

        <div className="border-t border-[#E6EAF0] pt-4 flex items-center justify-between text-xs">
          <span className="text-[#667085] truncate max-w-[220px]">{user?.email}</span>
          <button
            type="button"
            onClick={() => onLogout()}
            className="font-semibold text-[#86602B] hover:underline cursor-pointer"
          >
            Sign Out
          </button>
        </div>
      </div>
    </div>
  );
}
