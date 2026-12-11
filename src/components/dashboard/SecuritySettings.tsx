import React, { useState, useEffect } from "react";
import { doc, updateDoc, deleteField } from "firebase/firestore";
import { auth, db } from "../../lib/firebase";
import { Button } from "../ui/Button";
import { QRCodeSVG } from "qrcode.react";
import { 
  ShieldCheck, 
  ShieldAlert, 
  Copy, 
  Check, 
  X, 
  QrCode, 
  KeyRound, 
  RefreshCw,
  Download,
  Eye,
  EyeOff,
  Clock,
} from "lucide-react";
import { getAutoLogoutMinutes, setAutoLogoutMinutes } from "../common/AutoLogoutManager";

export default function SecuritySettings({ currentUserProfile, onProfileUpdate }: { currentUserProfile: any; onProfileUpdate?: () => void }) {
  const [logoutMinutes, setLogoutMinutes] = useState<number>(getAutoLogoutMinutes);
  const [savedFeedback, setSavedFeedback] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [twoFactorEnabled, setTwoFactorEnabled] = useState(!!currentUserProfile?.twoFactorEnabled);
  const [showSetup, setShowSetup] = useState(false);
  
  // Setup fields
  const [secret, setSecret] = useState("");
  const [otpauthUrl, setOtpauthUrl] = useState("");
  const [verificationCode, setVerificationCode] = useState("");
  const [step, setStep] = useState<"initial" | "qr" | "backup">("initial");
  const [backupCodes, setBackupCodes] = useState<string[]>([]);
  const [copiedIndex, setCopiedIndex] = useState<number | null>(null);
  const [copiedAll, setCopiedAll] = useState(false);
  const [showBackupGrid, setShowBackupGrid] = useState(false);

  useEffect(() => {
    if (currentUserProfile) {
      setTwoFactorEnabled(!!currentUserProfile.twoFactorEnabled);
      if (currentUserProfile.backupCodes) {
        setBackupCodes(currentUserProfile.backupCodes);
      }
    }
  }, [currentUserProfile]);

  const handleStartSetup = async () => {
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/auth/2fa/setup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: auth.currentUser?.email })
      });
      const data = await response.json();
      if (data.error) throw new Error(data.error);

      setSecret(data.secret);
      setOtpauthUrl(data.otpauthUrl);
      setStep("qr");
      setShowSetup(true);
    } catch (err: any) {
      setError(err.message || "Failed to trigger 2FA authenticator setup.");
    } finally {
      setLoading(false);
    }
  };

  const [confirmDisable, setConfirmDisable] = useState(false);

  const handleVerifyAndEnable = async () => {
    if (!verificationCode) {
      setError("Please key in your 6-digit confirmation code first.");
      return;
    }
    const uid = auth.currentUser?.uid;
    if (!uid) {
      setError("You must be signed in to enable Two-Factor Authentication.");
      return;
    }
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/auth/2fa/verify-and-enable", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId: uid,
          code: verificationCode.trim().replace(/\s/g, ""),
          secret
        })
      });
      const data = await response.json();
      if (data.error) throw new Error(data.error);

      if (!data.serverPersisted) {
        await updateDoc(doc(db, "users", uid), {
          uid,
          fullName: currentUserProfile?.fullName || currentUserProfile?.full_name || auth.currentUser?.email || "User",
          email: currentUserProfile?.email || auth.currentUser?.email,
          role: currentUserProfile?.role || "CAREGIVER",
          twoFactorEnabled: true,
          twoFactorSecret: secret,
          backupCodes: data.backupCodes
        });
      }

      setBackupCodes(data.backupCodes);
      setTwoFactorEnabled(true);
      setStep("backup");
      if (onProfileUpdate) onProfileUpdate();
    } catch (err: any) {
      setError(err.message || "Incorrect verification code. Please confirm code on auth application.");
    } finally {
      setLoading(false);
    }
  };

  const handleCancelSetup = () => {
    setShowSetup(false);
    setStep("initial");
    setVerificationCode("");
    setSecret("");
    setOtpauthUrl("");
    setError("");
  };

  const handleDisable2FA = async () => {
    const uid = auth.currentUser?.uid;
    if (!uid) return;
    setLoading(true);
    setError("");
    try {
      await fetch("/api/auth/2fa/disable", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: uid })
      });

      await updateDoc(doc(db, "users", uid), {
        uid,
        fullName: currentUserProfile?.fullName || currentUserProfile?.full_name || auth.currentUser?.email || "User",
        email: currentUserProfile?.email || auth.currentUser?.email,
        role: currentUserProfile?.role || "CAREGIVER",
        twoFactorEnabled: false,
        twoFactorSecret: deleteField(),
        backupCodes: deleteField()
      });

      setTwoFactorEnabled(false);
      setBackupCodes([]);
      setStep("initial");
      setShowSetup(false);
      setConfirmDisable(false);
      if (onProfileUpdate) onProfileUpdate();
    } catch (err: any) {
      setError(err.message || "Failed to deactivate Two-Factor state.");
    } finally {
      setLoading(false);
    }
  };

  const copyToClipboard = (text: string, index: number) => {
    navigator.clipboard.writeText(text);
    setCopiedIndex(index);
    setTimeout(() => setCopiedIndex(null), 1500);
  };

  const copyAllBackupCodes = () => {
    const codesText = backupCodes.join("\n");
    navigator.clipboard.writeText(codesText);
    setCopiedAll(true);
    setTimeout(() => setCopiedAll(false), 1500);
  };

  const downloadBackupCodes = () => {
    const fileContent = `VACS HOME CARE AGENCY SECURITY AUDIT\n====================================\nAccount: ${auth.currentUser?.email}\nVerification State: 2FA Backup Keys\n\nBackup Codes (Each is single-use only):\n------------------------------------\n${backupCodes.join("\n")}\n\nKeep this document securely offline. Do not share codes with caregivers or third-party supervisors.`;
    const element = document.createElement("a");
    const file = new Blob([fileContent], { type: "text/plain" });
    element.href = URL.createObjectURL(file);
    element.download = "VACS-backup-codes.txt";
    document.body.appendChild(element);
    element.click();
    document.body.removeChild(element);
  };

  return (
    <div className="bg-white border border-slate-200 rounded-[2.5rem] p-8 md:p-10 shadow-sm space-y-8 font-sans">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h3 className="text-xl font-black text-[#212E61] tracking-tight uppercase italic flex items-center gap-2">
            <KeyRound size={20} className="text-[#86602B]" />
            Two-Step Verification
          </h3>
          <p className="text-[10px] text-[#667085] font-bold uppercase tracking-widest mt-1">
            Extra sign-in protection using an authenticator app
          </p>
        </div>
        <div className="flex items-center">
          {twoFactorEnabled ? (
            <span className="inline-flex items-center gap-1.5 px-4 h-9 text-[9px] font-black uppercase tracking-widest rounded-full bg-emerald-50 text-emerald-600 border border-emerald-100">
              <ShieldCheck size={12} strokeWidth={3} /> Activated
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 px-4 h-9 text-[9px] font-black uppercase tracking-widest rounded-full bg-rose-50 text-rose-600 border border-rose-100">
              <ShieldAlert size={12} strokeWidth={3} /> Disabled
            </span>
          )}
        </div>
      </div>

      {error && (
        <div className="p-4 bg-red-50/10 border border-red-500/10 text-red-500 text-[11px] font-black uppercase tracking-tight rounded-2xl flex items-center gap-3">
          <ShieldAlert size={16} className="shrink-0" />
          <span className="flex-1">{error}</span>
        </div>
      )}

      {!showSetup && !twoFactorEnabled && (
        <div className="space-y-6">
          <p className="text-sm text-[#667085] leading-relaxed font-semibold">
            Two-Step Verification protects your account by asking for a 6-digit code from your authenticator app (such as Google Authenticator) whenever you sign in.
          </p>
          <div className="pt-2">
            <Button
              onClick={handleStartSetup}
              disabled={loading}
              className="px-8 h-12 text-[10px] font-black uppercase tracking-[0.2em] rounded-full bg-[#212E61] text-white hover:bg-[#1A2550] border-none transition-colors duration-150 shadow-md shadow-slate-900/5"
            >
              {loading ? "Preparing Setup..." : "Turn On Two-Step Verification"}
            </Button>
          </div>
        </div>
      )}

      {showSetup && step === "qr" && (
        <div className="space-y-8 bg-[#F7F8FA] border border-[#E6EAF0] rounded-[2rem] p-8">
          <div className="flex flex-col md:flex-row gap-8 items-center">
            <div className="bg-white p-5 rounded-3xl border border-[#E6EAF0] shadow-sm shrink-0">
              {otpauthUrl ? (
                <QRCodeSVG value={otpauthUrl} size={160} level="M" />
              ) : (
                <div className="w-[160px] h-[160px] bg-slate-100 flex items-center justify-center rounded-2xl">
                  <QrCode size={40} className="text-slate-300" />
                </div>
              )}
            </div>

            <div className="space-y-4">
              <h4 className="text-sm font-black text-[#212E61] uppercase tracking-wider">
                1. Scan the QR Code
              </h4>
              <p className="text-xs text-[#667085] font-semibold leading-relaxed">
                Open your authenticator app (Google Authenticator, Microsoft Authenticator, or Authy) and scan this code.
              </p>
              <div className="py-2 px-3 bg-white rounded-xl border border-[#E6EAF0] inline-block">
                <p className="text-[10px] text-[#667085] font-bold uppercase tracking-wider">Manual Setup Key</p>
                <p className="text-xs font-mono font-black text-[#263044] tracking-wider mt-0.5 select-all">{secret}</p>
              </div>
            </div>
          </div>

          <div className="border-t border-[#E6EAF0] pt-6 space-y-4">
            <h4 className="text-sm font-black text-[#212E61] uppercase tracking-wider">
              2. Enter Your 6-Digit Code
            </h4>
            <p className="text-xs text-[#667085] font-semibold leading-relaxed">
              Type the 6-digit code shown in your authenticator app to finish setup.
            </p>

            <div className="flex flex-col sm:flex-row gap-4 max-w-md">
              <input
                type="text"
                placeholder="000000"
                maxLength={6}
                value={verificationCode}
                onChange={(e) => setVerificationCode(e.target.value.replace(/\D/g, ""))}
                className="flex-1 p-4 bg-white border border-[#E6EAF0] rounded-2xl text-center text-sm font-black tracking-[0.4em] outline-none placeholder:tracking-normal focus:border-[#CEA663]"
              />
              <Button
                onClick={handleVerifyAndEnable}
                disabled={loading}
                className="px-6 h-14 text-[10px] font-black uppercase tracking-[0.2em] rounded-full bg-[#CEA663] text-[#212E61] hover:bg-[#B88F4D] border-none"
              >
                {loading ? "Verifying..." : "Activate Protection"}
              </Button>
            </div>
          </div>

          <div className="border-t border-[#E6EAF0] pt-6 flex justify-end">
            <button
              onClick={handleCancelSetup}
              className="px-6 py-2.5 text-[9px] font-black uppercase tracking-widest text-[#667085] hover:text-[#263044] transition-colors"
            >
              Skip Setup (Continue to Dashboard)
            </button>
          </div>
        </div>
      )}

      {showSetup && step === "backup" && (
        <div className="space-y-8 bg-[#F7F0E4]/50 border border-[#CEA663]/30 rounded-[2rem] p-8">
          <div className="space-y-2">
            <h4 className="text-sm font-black text-[#212E61] uppercase tracking-wider flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-amber-500"></span>
              Emergency Recovery Backup Codes
            </h4>
            <p className="text-xs text-[#667085] font-semibold leading-relaxed">
              VACS created 10 single-use backup codes. Save them safely in case you lose your phone or cannot open your authenticator app.
            </p>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
            {backupCodes.map((codeText, ind) => (
              <div 
                key={ind}
                onClick={() => copyToClipboard(codeText, ind)}
                className="bg-white border border-[#E6EAF0] rounded-xl px-4 py-2.5 flex items-center justify-between group cursor-pointer hover:border-[#CEA663] transition-colors duration-150"
              >
                <span className="font-mono text-[10px] font-black text-[#263044] tracking-wider">
                  {codeText}
                </span>
                <span className="text-slate-300 group-hover:text-[#86602B] transition-colors shrink-0">
                  {copiedIndex === ind ? <Check size={12} className="text-emerald-500" /> : <Copy size={12} />}
                </span>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap gap-4 pt-2">
            <Button
              onClick={copyAllBackupCodes}
              className="inline-flex items-center gap-2 px-6 h-11 text-[9px] font-black uppercase tracking-widest rounded-full bg-slate-100 text-[#212E61] hover:bg-slate-200 border-none"
            >
              {copiedAll ? <Check size={12} className="text-emerald-500" /> : <Copy size={12} />}
              {copiedAll ? "All Codes Copied" : "Copy All Codes"}
            </Button>
            <Button
              onClick={downloadBackupCodes}
              className="inline-flex items-center gap-2 px-6 h-11 text-[9px] font-black uppercase tracking-widest rounded-full bg-slate-100 text-[#212E61] hover:bg-slate-200 border-none"
            >
              <Download size={12} /> Download Backup Codes
            </Button>
            <Button
              onClick={() => {
                setShowSetup(false);
                setStep("initial");
                setVerificationCode("");
              }}
              className="px-8 h-11 text-[9px] font-black uppercase tracking-widest rounded-full bg-[#212E61] text-white hover:bg-[#1A2550] border-none ml-auto"
            >
              Finish Setup
            </Button>
          </div>
        </div>
      )}

      {twoFactorEnabled && step !== "backup" && (
        <div className="space-y-6">
          <div className="bg-[#EEF6F6] border border-[#A3C7CF]/40 rounded-[2rem] p-6 space-y-4">
            <h4 className="text-sm font-black text-[#212E61] uppercase tracking-wider flex items-center gap-2">
              <ShieldCheck size={18} className="text-emerald-600" /> Two-Step Verification Is Active
            </h4>
            <p className="text-xs text-[#667085] leading-relaxed font-semibold">
              Your account is protected. Signing in from a new device requires a 6-digit verification code.
            </p>
          </div>

          <div className="pt-4 flex flex-wrap gap-3">
            <Button
              onClick={() => {
                setShowBackupGrid(!showBackupGrid);
              }}
              className="inline-flex items-center gap-2 px-6 h-11 text-[9px] font-black uppercase tracking-widest rounded-full bg-[#F7F8FA] text-[#263044] hover:bg-slate-100 border border-[#E6EAF0]"
            >
              {showBackupGrid ? <EyeOff size={12} /> : <Eye size={12} />}
              {showBackupGrid ? "Hide Recovery Codes" : "View Backup Codes"}
            </Button>
            {!confirmDisable ? (
              <Button
                onClick={() => setConfirmDisable(true)}
                disabled={loading}
                className="px-6 h-11 text-[9px] font-black uppercase tracking-widest rounded-full bg-rose-50 text-rose-600 hover:bg-rose-100 border border-rose-200 ml-auto"
              >
                Turn Off Two-Step Verification
              </Button>
            ) : (
              <div className="flex items-center gap-2 ml-auto">
                <Button
                  onClick={handleDisable2FA}
                  disabled={loading}
                  className="px-5 h-11 text-[9px] font-black uppercase tracking-widest rounded-full bg-rose-600 text-white hover:bg-rose-700 border-none"
                >
                  {loading ? "Turning Off..." : "Confirm Turn Off"}
                </Button>
                <Button
                  onClick={() => setConfirmDisable(false)}
                  disabled={loading}
                  variant="ghost"
                  className="px-4 h-11 text-[9px] font-black uppercase tracking-widest rounded-full border border-[#E6EAF0]"
                >
                  Cancel
                </Button>
              </div>
            )}
          </div>

          {showBackupGrid && backupCodes.length > 0 && (
            <div className="bg-[#F7F8FA] border border-[#E6EAF0] rounded-[2rem] p-6 space-y-4 animate-fadeIn">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="text-xs font-black text-[#212E61] uppercase tracking-wider">Remaining Unused Backup Codes ({backupCodes.length})</h4>
                  <p className="text-[10px] text-[#667085] font-semibold uppercase tracking-widest mt-0.5">Each code can be used once if you lose your authenticator app</p>
                </div>
                <button 
                  onClick={copyAllBackupCodes}
                  className="text-[10px] text-[#86602B] hover:underline font-black uppercase tracking-widest"
                >
                  {copiedAll ? "Copied" : "Copy Codes"}
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                {backupCodes.map((codeText, index) => (
                  <div 
                    key={index}
                    onClick={() => copyToClipboard(codeText, index)}
                    className="bg-white border border-[#E6EAF0] rounded-xl px-4 py-2 flex items-center justify-between cursor-pointer hover:border-[#CEA663] transition-colors duration-150"
                  >
                    <span className="font-mono text-[9px] font-black text-[#263044] tracking-wider">{codeText}</span>
                    <span className="text-slate-300">
                      {copiedIndex === index ? <Check size={10} className="text-emerald-500" /> : <Copy size={10} />}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Auto-Logout / Session Inactivity Timeout Card */}
      <div className="bg-white border border-[#E6EAF0] rounded-2xl p-6 sm:p-7 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#EEF6F6] text-[#212E61] flex items-center justify-center shrink-0">
              <Clock size={20} />
            </div>
            <div>
              <h3 className="text-base font-bold text-[#212E61]">
                Automatic Sign-Out (Inactivity Timeout)
              </h3>
              <p className="text-xs text-[#667085] mt-0.5">
                Automatically signs out your account if no keyboard or mouse activity is detected.
              </p>
            </div>
          </div>
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#ECFDF5] text-[#065F46] border border-[#A7F3D0] text-xs font-bold w-fit">
            <ShieldCheck size={13} /> {logoutMinutes} Minutes Active
          </span>
        </div>

        <p className="text-xs sm:text-sm text-[#475569] leading-relaxed">
          Choose how long to wait before VACS signs you out. When 60 seconds remain, a warning countdown will prompt you to stay signed in or sign out.
        </p>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-1">
          {[
            { minutes: 15, label: "15 Minutes", subtext: "Recommended" },
            { minutes: 30, label: "30 Minutes", subtext: "Standard" },
            { minutes: 60, label: "60 Minutes", subtext: "Extended" },
            { minutes: 120, label: "2 Hours", subtext: "Maximum" },
          ].map((opt) => {
            const isSelected = logoutMinutes === opt.minutes;
            return (
              <button
                key={opt.minutes}
                type="button"
                onClick={() => {
                  setLogoutMinutes(opt.minutes);
                  setAutoLogoutMinutes(opt.minutes);
                  setSavedFeedback(`Auto sign-out timeout updated to ${opt.minutes} minutes.`);
                  setTimeout(() => setSavedFeedback(null), 4000);
                }}
                className={`p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                  isSelected
                    ? "bg-[#212E61] text-white border-[#212E61] shadow-sm"
                    : "bg-[#F7F8FA] text-[#212E61] border-[#E6EAF0] hover:border-[#CEA663]"
                }`}
              >
                <p className="text-xs sm:text-sm font-bold">{opt.label}</p>
                <p
                  className={`text-[10px] mt-0.5 font-medium ${
                    isSelected ? "text-[#CEA663]" : "text-[#667085]"
                  }`}
                >
                  {opt.subtext}
                </p>
              </button>
            );
          })}
        </div>

        {savedFeedback && (
          <div className="p-3 bg-[#ECFDF5] border border-[#A7F3D0] rounded-xl text-xs font-semibold text-[#065F46] flex items-center gap-2 animate-in fade-in">
            <Check size={14} className="shrink-0" />
            <span>{savedFeedback}</span>
          </div>
        )}
      </div>
    </div>
  );
}
