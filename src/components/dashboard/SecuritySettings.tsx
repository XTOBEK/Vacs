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
  EyeOff
} from "lucide-react";

export default function SecuritySettings({ currentUserProfile, onProfileUpdate }: { currentUserProfile: any; onProfileUpdate?: () => void }) {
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
          <h3 className="text-xl font-black text-[#0B1D45] tracking-tight uppercase italic flex items-center gap-2">
            <KeyRound size={20} className="text-[#C5A069]" />
            Two-Factor Protection Nodes
          </h3>
          <p className="text-[10px] text-slate-400 font-bold uppercase tracking-widest mt-1">
            Standard cryptographic app-based login shielding
          </p>
        </div>
        <div className="flex items-center">
          {twoFactorEnabled ? (
            <span className="inline-flex items-center gap-1.5 px-4 h-9 text-[9px] font-black uppercase tracking-widest rounded-full bg-emerald-50 text-emerald-600 border border-emerald-100">
              <ShieldCheck size={12} strokeWidth={3} /> Activated
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 px-4 h-9 text-[9px] font-black uppercase tracking-widest rounded-full bg-rose-50 text-rose-600 border border-rose-100 animate-pulse">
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
          <p className="text-sm text-slate-500 leading-relaxed font-semibold">
            Two-Factor Authentication (2FA) inserts an additional verification layer by requiring a dynamic 6-digit credential from your authenticator app (e.g. Google Authenticator) whenever standard credentials are verify-authenticated.
          </p>
          <div className="pt-2">
            <Button
              onClick={handleStartSetup}
              disabled={loading}
              className="px-8 h-12 text-[10px] font-black uppercase tracking-[0.2em] rounded-full bg-[#0B1D45] text-white hover:bg-slate-850 border-none transition-all shadow-md shadow-slate-900/5"
            >
              {loading ? "Preparing Cryptographic Handshake..." : "Configure 2FA State"}
            </Button>
          </div>
        </div>
      )}

      {showSetup && step === "qr" && (
        <div className="space-y-8 bg-slate-50/70 border border-slate-150 rounded-[2rem] p-8">
          <div className="flex flex-col md:flex-row gap-8 items-center">
            <div className="bg-white p-5 rounded-3xl border border-slate-200 shadow-sm shrink-0">
              {otpauthUrl ? (
                <QRCodeSVG value={otpauthUrl} size={160} level="M" />
              ) : (
                <div className="w-[160px] h-[160px] bg-slate-100 flex items-center justify-center rounded-2xl animate-pulse">
                  <QrCode size={40} className="text-slate-300" />
                </div>
              )}
            </div>

            <div className="space-y-4">
              <h4 className="text-sm font-black text-[#0B1D45] uppercase tracking-wider">
                1. Link Account QR Node
              </h4>
              <p className="text-xs text-slate-500 font-semibold leading-relaxed">
                Scan this barcode utilizing your authenticator application (Google Authenticator, Microsoft Authenticator, Authy, etc.).
              </p>
              <div className="py-2 px-3 bg-white rounded-xl border border-slate-200 inline-block">
                <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">Manual Setup Key</p>
                <p className="text-xs font-mono font-black text-slate-700 tracking-wider mt-0.5 select-all">{secret}</p>
              </div>
            </div>
          </div>

          <div className="border-t border-slate-200/60 pt-6 space-y-4">
            <h4 className="text-sm font-black text-[#0B1D45] uppercase tracking-wider">
              2. Confirm Security Handshake
            </h4>
            <p className="text-xs text-slate-500 font-semibold leading-relaxed">
              Enter the dynamic 6-digit confirmation code currently displayed inside your auth application to activate.
            </p>

            <div className="flex flex-col sm:flex-row gap-4 max-w-md">
              <input
                type="text"
                placeholder="000000"
                maxLength={6}
                value={verificationCode}
                onChange={(e) => setVerificationCode(e.target.value.replace(/\D/g, ""))}
                className="flex-1 p-4 bg-white border border-slate-200 rounded-2xl text-center text-sm font-black tracking-[0.4em] outline-none placeholder:tracking-normal focus:border-[#C5A069]"
              />
              <Button
                onClick={handleVerifyAndEnable}
                disabled={loading}
                className="px-6 h-14 text-[10px] font-black uppercase tracking-[0.2em] rounded-full bg-[#C5A069] text-[#0B1D45] hover:bg-[#B49158] border-none"
              >
                {loading ? "Verifying..." : "Enable Node 2FA"}
              </Button>
            </div>
          </div>

          <div className="border-t border-slate-200/60 pt-6 flex justify-end">
            <button
              onClick={handleCancelSetup}
              className="px-6 py-2.5 text-[9px] font-black uppercase tracking-widest text-slate-400 hover:text-slate-600 transition-colors"
            >
              Skip Setup (Continue to dashboard)
            </button>
          </div>
        </div>
      )}

      {showSetup && step === "backup" && (
        <div className="space-y-8 bg-amber-500/[0.03] border border-amber-500/20 rounded-[2rem] p-8">
          <div className="space-y-2">
            <h4 className="text-sm font-black text-[#0B1D45] uppercase tracking-wider flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-amber-500 animate-ping"></span>
              Emergency Recovery Backup Keys
            </h4>
            <p className="text-xs text-slate-500 font-semibold leading-relaxed">
              VACS generated **10 emergency alphanumeric backup codes**. If you ever lose your phone or are unable to access your authenticator application, each of these codes can be typed into the passcode field one time to securely authenticate.
            </p>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
            {backupCodes.map((codeText, ind) => (
              <div 
                key={ind}
                onClick={() => copyToClipboard(codeText, ind)}
                className="bg-white border border-slate-200 rounded-xl px-4 py-2.5 flex items-center justify-between group cursor-pointer hover:border-[#C5A069] transition-all"
              >
                <span className="font-mono text-[10px] font-black text-slate-700 tracking-wider">
                  {codeText}
                </span>
                <span className="text-slate-300 group-hover:text-[#C5A069] transition-colors shrink-0">
                  {copiedIndex === ind ? <Check size={12} className="text-emerald-500" /> : <Copy size={12} />}
                </span>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap gap-4 pt-2">
            <Button
              onClick={copyAllBackupCodes}
              className="inline-flex items-center gap-2 px-6 h-11 text-[9px] font-black uppercase tracking-widest rounded-full bg-slate-100 text-[#0B1D45] hover:bg-slate-200 border-none"
            >
              {copiedAll ? <Check size={12} className="text-emerald-500" /> : <Copy size={12} />}
              {copiedAll ? "All Codes Copied" : "Copy All Keys"}
            </Button>
            <Button
              onClick={downloadBackupCodes}
              className="inline-flex items-center gap-2 px-6 h-11 text-[9px] font-black uppercase tracking-widest rounded-full bg-slate-100 text-[#0B1D45] hover:bg-slate-200 border-none"
            >
              <Download size={12} /> Download Offline Keys Document
            </Button>
            <Button
              onClick={() => {
                setShowSetup(false);
                setStep("initial");
                setVerificationCode("");
              }}
              className="px-8 h-11 text-[9px] font-black uppercase tracking-widest rounded-full bg-[#0B1D45] text-white hover:bg-slate-850 border-none ml-auto"
            >
              Exit Verification Setup Gate
            </Button>
          </div>
        </div>
      )}

      {twoFactorEnabled && step !== "backup" && (
        <div className="space-y-6">
          <div className="bg-emerald-500/[0.02] border border-emerald-500/10 rounded-[2rem] p-6 space-y-4">
            <h4 className="text-sm font-black text-slate-800 uppercase tracking-wider flex items-center gap-2">
              <ShieldCheck size={18} className="text-emerald-500" /> Account Authenticator Node Online
            </h4>
            <p className="text-xs text-slate-500 leading-relaxed font-semibold">
              Crypto keys are synchronizing. Every login challenge on secondary devices for caregiver, clinician, or guest sessions now requires interactive verification.
            </p>
          </div>

          <div className="pt-4 flex flex-wrap gap-3">
            <Button
              onClick={() => {
                setShowBackupGrid(!showBackupGrid);
              }}
              className="inline-flex items-center gap-2 px-6 h-11 text-[9px] font-black uppercase tracking-widest rounded-full bg-slate-50 text-slate-600 hover:bg-slate-100 border border-slate-200"
            >
              {showBackupGrid ? <EyeOff size={12} /> : <Eye size={12} />}
              {showBackupGrid ? "Hide Recovery Keys" : "Audit Access Backup Codes"}
            </Button>
            {!confirmDisable ? (
              <Button
                onClick={() => setConfirmDisable(true)}
                disabled={loading}
                className="px-6 h-11 text-[9px] font-black uppercase tracking-widest rounded-full bg-rose-50 text-rose-600 hover:bg-rose-100 border border-rose-250 ml-auto"
              >
                Disable Two-Factor Shield
              </Button>
            ) : (
              <div className="flex items-center gap-2 ml-auto">
                <Button
                  onClick={handleDisable2FA}
                  disabled={loading}
                  className="px-5 h-11 text-[9px] font-black uppercase tracking-widest rounded-full bg-rose-600 text-white hover:bg-rose-700 border-none"
                >
                  {loading ? "Deactivating..." : "Confirm Disable"}
                </Button>
                <Button
                  onClick={() => setConfirmDisable(false)}
                  disabled={loading}
                  variant="ghost"
                  className="px-4 h-11 text-[9px] font-black uppercase tracking-widest rounded-full border border-slate-200"
                >
                  Cancel
                </Button>
              </div>
            )}
          </div>

          {showBackupGrid && backupCodes.length > 0 && (
            <div className="bg-slate-50 border border-slate-150 rounded-[2rem] p-6 space-y-4 animate-fadeIn">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="text-xs font-black text-[#0B1D45] uppercase tracking-wider">Remaining Unused Recovery Keys ({backupCodes.length})</h4>
                  <p className="text-[10px] text-slate-400 font-semibold uppercase tracking-widest mt-0.5">Use keys once if your authentication application is lost</p>
                </div>
                <button 
                  onClick={copyAllBackupCodes}
                  className="text-[10px] text-[#C5A069] hover:underline font-black uppercase tracking-widest"
                >
                  {copiedAll ? "Copied" : "Copy Codes"}
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                {backupCodes.map((codeText, index) => (
                  <div 
                    key={index}
                    onClick={() => copyToClipboard(codeText, index)}
                    className="bg-white border border-slate-200 rounded-xl px-4 py-2 flex items-center justify-between cursor-pointer hover:border-[#C5A069] transition-all"
                  >
                    <span className="font-mono text-[9px] font-black text-slate-600 tracking-wider font-semibold">{codeText}</span>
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
    </div>
  );
}
