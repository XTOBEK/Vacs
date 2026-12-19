import React, { useState } from "react";
import {
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Mail,
  ShieldAlert,
  X,
} from "lucide-react";
import {
  EmailAuthProvider,
  reauthenticateWithCredential,
  sendPasswordResetEmail,
  updatePassword,
} from "firebase/auth";
import { addDoc, collection, doc, setDoc } from "firebase/firestore";
import { auth, db } from "../../lib/firebase";
import { getAuthenticatedHeaders } from "../../lib/rbac";
import { Button } from "../ui/Button";
import { cn } from "../../lib/utils";

interface AccountPasswordModalProps {
  isOpen: boolean;
  user: any;
  onClose: () => void;
}

export function AccountPasswordModal({
  isOpen,
  user,
  onClose,
}: AccountPasswordModalProps) {
  const [tab, setTab] = useState<"change" | "reset">("change");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [successMsg, setSuccessMsg] = useState("");

  if (!isOpen) return null;

  const accountEmail = String(auth.currentUser?.email || user?.email || "").trim().toLowerCase();

  const resetFeedback = () => {
    setError("");
    setSuccessMsg("");
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    resetFeedback();

    if (!currentPassword.trim()) {
      setError("Please enter your current password.");
      return;
    }
    if (newPassword.length < 8) {
      setError("Your new password must be at least 8 characters long.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setError("The new passwords do not match.");
      return;
    }
    if (newPassword === currentPassword) {
      setError("Please pick a new password that is different from your current one.");
      return;
    }

    const fbUser = auth.currentUser;
    if (!fbUser || !accountEmail) {
      setError("Please sign in again to change your password.");
      return;
    }

    setLoading(true);
    try {
      const credential = EmailAuthProvider.credential(accountEmail, currentPassword);
      await reauthenticateWithCredential(fbUser, credential);
      await updatePassword(fbUser, newPassword);

      const nowIso = new Date().toISOString();
      await setDoc(
        doc(db, "users", fbUser.uid),
        {
          uid: fbUser.uid,
          email: accountEmail,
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
          title: "Password Changed",
          message: "You updated your VACS sign-in password.",
          text: "You updated your VACS sign-in password.",
          branchId: user?.branchId || "owerri",
          read: false,
          createdAt: nowIso,
        });
      } catch {
        // non-blocking
      }

      try {
        const headers = await getAuthenticatedHeaders();
        await fetch("/api/auth/mark-password-changed", {
          method: "POST",
          headers,
          body: JSON.stringify({
            reason: "Password updated from dashboard settings",
            role: user?.isSuper ? "SUPERADMIN" : user?.role,
          }),
        });
      } catch {
        // non-blocking
      }

      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setSuccessMsg("Your password has been updated. A confirmation email was sent to your inbox.");
    } catch (err: any) {
      if (err?.code === "auth/wrong-password" || err?.code === "auth/invalid-credential") {
        setError("Your current password is incorrect. Try again or send a reset link.");
      } else if (err?.code === "auth/weak-password") {
        setError("Please use a stronger password with letters and numbers.");
      } else {
        setError(err?.message || "Could not update your password right now.");
      }
    } finally {
      setLoading(false);
    }
  };

  const handleSendResetEmail = async () => {
    resetFeedback();
    if (!accountEmail || !accountEmail.includes("@")) {
      setError("No email address is linked to this account.");
      return;
    }
    setLoading(true);
    try {
      await sendPasswordResetEmail(auth, accountEmail);
      const fbUid = auth.currentUser?.uid || user?.uid;
      if (fbUid) {
        try {
          await addDoc(collection(db, "notifications"), {
            userId: fbUid,
            type: "SECURITY_UPDATE",
            title: "Password Reset Email Sent",
            message: `We sent a password reset link to ${accountEmail}.`,
            text: `We sent a password reset link to ${accountEmail}.`,
            branchId: user?.branchId || "owerri",
            read: false,
            createdAt: new Date().toISOString(),
          });
        } catch {
          // non-blocking
        }
      }
      setSuccessMsg(`Reset link sent to ${accountEmail}. Check your inbox and spam folder.`);
    } catch (err: any) {
      setError(err?.message || "Could not send password reset email right now.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[130] flex items-center justify-center p-4 bg-[#212E61]/55 backdrop-blur-xs font-sans">
      <div className="w-full max-w-md bg-white rounded-2xl border border-[#E6EAF0] shadow-2xl overflow-hidden">
        <div className="bg-[#212E61] text-white p-5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
              <KeyRound size={20} className="text-[#CEA663]" />
            </div>
            <div className="min-w-0">
              <h3 className="text-base font-bold truncate">Password &amp; Sign-In</h3>
              <p className="text-xs text-[#A3C7CF] truncate">
                {user?.username ? `@${user.username} · ` : ""}
                {accountEmail || "Account"}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close password settings"
            className="min-w-[40px] min-h-[40px] rounded-xl hover:bg-white/10 flex items-center justify-center cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0]">
            <button
              type="button"
              onClick={() => {
                setTab("change");
                resetFeedback();
              }}
              className={cn(
                "py-2 px-3 rounded-lg text-xs font-bold transition-colors cursor-pointer",
                tab === "change"
                  ? "bg-[#212E61] text-white"
                  : "text-[#667085] hover:text-[#212E61]"
              )}
            >
              Change Password
            </button>
            <button
              type="button"
              onClick={() => {
                setTab("reset");
                resetFeedback();
              }}
              className={cn(
                "py-2 px-3 rounded-lg text-xs font-bold transition-colors cursor-pointer",
                tab === "reset"
                  ? "bg-[#212E61] text-white"
                  : "text-[#667085] hover:text-[#212E61]"
              )}
            >
              Reset by Email
            </button>
          </div>

          {error && (
            <div className="p-3.5 rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-[#991B1B] text-xs font-semibold flex items-start gap-2">
              <ShieldAlert size={16} className="shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {successMsg && (
            <div className="p-3.5 rounded-xl bg-[#D1FAE5] border border-[#A7F3D0] text-[#065F46] text-xs font-semibold flex items-start gap-2">
              <CheckCircle2 size={16} className="shrink-0 mt-0.5" />
              <span>{successMsg}</span>
            </div>
          )}

          {tab === "change" ? (
            <form onSubmit={handleChangePassword} className="space-y-3.5">
              <div>
                <label className="block text-xs font-bold text-[#475569] mb-1">
                  Current Password
                </label>
                <div className="relative">
                  <input
                    type={showCurrent ? "text" : "password"}
                    required
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    placeholder="Enter current password"
                    className="w-full h-11 pl-3.5 pr-10 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-sm outline-none focus:border-[#212E61]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowCurrent((p) => !p)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[#667085]"
                    aria-label="Toggle current password visibility"
                  >
                    {showCurrent ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-[#475569] mb-1">
                  New Password
                </label>
                <div className="relative">
                  <input
                    type={showNew ? "text" : "password"}
                    required
                    minLength={8}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="At least 8 characters"
                    className="w-full h-11 pl-3.5 pr-10 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-sm outline-none focus:border-[#212E61]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowNew((p) => !p)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[#667085]"
                    aria-label="Toggle new password visibility"
                  >
                    {showNew ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-[#475569] mb-1">
                  Confirm New Password
                </label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Type new password again"
                  className="w-full h-11 px-3.5 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-sm outline-none focus:border-[#212E61]"
                />
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <Button type="button" variant="outline" onClick={onClose}>
                  Close
                </Button>
                <Button
                  type="submit"
                  disabled={loading}
                  className="bg-[#212E61] text-white hover:bg-[#19234B]"
                >
                  <Lock size={15} />
                  <span>{loading ? "Saving..." : "Update Password"}</span>
                </Button>
              </div>
            </form>
          ) : (
            <div className="space-y-4">
              <div className="p-4 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] space-y-1.5">
                <p className="text-xs font-bold text-[#212E61]">Reset Link Recipient</p>
                <p className="text-sm font-semibold text-[#263044] break-all">
                  {accountEmail || "No email on file"}
                </p>
                <p className="text-xs text-[#667085] leading-relaxed">
                  Forgot your password or want a fresh link? We will email a secure reset link to your inbox right away.
                </p>
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-1">
                <Button type="button" variant="outline" onClick={onClose}>
                  Close
                </Button>
                <Button
                  type="button"
                  disabled={loading || !accountEmail}
                  onClick={handleSendResetEmail}
                  className="bg-[#212E61] text-white hover:bg-[#19234B]"
                >
                  <Mail size={15} />
                  <span>{loading ? "Sending..." : "Send Reset Link"}</span>
                </Button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
