import React, { useState } from "react";
import { Eye, EyeOff, Lock, ShieldCheck, User, ArrowRight } from "lucide-react";
import { StaffRole } from "./types";

interface LoginScreenProps {
  onLoginSuccess: (role: StaffRole, username: string) => void;
}

export default function LoginScreen({ onLoginSuccess }: LoginScreenProps) {
  const [username, setUsername] = useState("amaka.okafor");
  const [password, setPassword] = useState("Mastersafe@2027");
  const [showPassword, setShowPassword] = useState(false);
  const [selectedRoleHint, setSelectedRoleHint] = useState<StaffRole>("CAREGIVER");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleRolePreset = (role: StaffRole) => {
    setSelectedRoleHint(role);
    setUsername(role === "CAREGIVER" ? "amaka.okafor" : "rn.chidinma");
    setPassword("Mastersafe@2027");
    setError("");
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    const cleanUser = username.trim().toLowerCase();
    const cleanPass = password.trim();

    if (!cleanUser || !cleanPass) {
      setError("Please enter both your staff username and password.");
      return;
    }

    setSubmitting(true);
    try {
      const isValidDemoPass = cleanPass === "Mastersafe@2027" || cleanPass === "vacs2026" || cleanPass.length >= 6;
      if (!isValidDemoPass) {
        setError("Password must be at least 6 characters. Demo password is Mastersafe@2027.");
        setSubmitting(false);
        return;
      }

      let resolvedRole: StaffRole = selectedRoleHint;
      if (cleanUser.includes("rn") || cleanUser.includes("chidinma") || cleanUser.includes("supervisor")) {
        resolvedRole = "RN_SUPERVISOR";
      } else if (cleanUser.includes("amaka") || cleanUser.includes("caregiver")) {
        resolvedRole = "CAREGIVER";
      }

      onLoginSuccess(resolvedRole, cleanUser);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F7F8FA] text-slate-900 flex flex-col justify-center px-4 py-10 sm:px-6 lg:px-8 font-sans">
      <div className="w-full max-w-4xl mx-auto grid lg:grid-cols-12 gap-8 items-stretch">
        {/* Brand Context Panel */}
        <div className="lg:col-span-5 bg-[#212E61] text-white rounded-3xl p-8 sm:p-10 flex flex-col justify-between shadow-sm">
          <div>
            <p className="text-xs font-semibold tracking-wide text-[#CEA663]">
              Visiting Angels Caregivers Solutions
            </p>
            <h1 className="mt-3 text-2xl sm:text-3xl font-bold tracking-tight text-white [text-wrap:balance]" style={{ fontFamily: "var(--font-display)" }}>
              Non-Medical Home Care Staff Portal
            </h1>
            <p className="mt-4 text-sm leading-relaxed text-[#A3C7CF]">
              Built for field caregivers and RN Supervisors supporting clients and families across Nigeria with calm, reliable daily living support.
            </p>
          </div>

          <div className="mt-8 pt-6 border-t border-white/15 space-y-3 text-xs text-[#EEF6F6]">
            <div className="flex items-start gap-2.5">
              <ShieldCheck size={16} className="text-[#CEA663] shrink-0 mt-0.5" />
              <span>Daily care routines, wellness checks, and end-of-shift summaries in one place.</span>
            </div>
            <p className="text-[#A3C7CF]">
              Demo credentials: <span className="font-mono text-white">amaka.okafor</span> or <span className="font-mono text-white">rn.chidinma</span> · Password: <span className="font-mono text-white">Mastersafe@2027</span>
            </p>
          </div>
        </div>

        {/* Sign-In Card */}
        <div className="lg:col-span-7 bg-white rounded-3xl border border-slate-200/80 p-7 sm:p-10 shadow-sm flex flex-col justify-center">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
            <div>
              <h2 className="text-xl font-bold text-slate-900 tracking-tight" style={{ fontFamily: "var(--font-display)" }}>
                Staff Sign In
              </h2>
              <p className="text-sm text-slate-500 mt-1">
                Sign in with your VACS username and password, or choose a role preview below.
              </p>
            </div>
          </div>

          {/* Quick Role Fill Controls */}
          <div className="mb-6">
            <p className="text-xs font-medium text-slate-500 mb-2">Quick role preset</p>
            <div className="grid grid-cols-2 gap-2 p-1 bg-[#F7F8FA] rounded-xl border border-slate-200/70">
              <button
                type="button"
                onClick={() => handleRolePreset("CAREGIVER")}
                className={`min-h-[44px] px-3 py-2 rounded-lg text-sm font-semibold transition-colors whitespace-nowrap ${
                  selectedRoleHint === "CAREGIVER"
                    ? "bg-white text-[#212E61] shadow-sm border border-slate-200/60"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                Caregiver Preset
              </button>
              <button
                type="button"
                onClick={() => handleRolePreset("RN_SUPERVISOR")}
                className={`min-h-[44px] px-3 py-2 rounded-lg text-sm font-semibold transition-colors whitespace-nowrap ${
                  selectedRoleHint === "RN_SUPERVISOR"
                    ? "bg-white text-[#212E61] shadow-sm border border-slate-200/60"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                RN Supervisor Preset
              </button>
            </div>
          </div>

          {error && (
            <div role="alert" className="mb-5 p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-sm font-medium">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label htmlFor="staff-username" className="block text-sm font-medium text-slate-700 mb-1.5">
                Staff Username or Email
              </label>
              <div className="relative">
                <User size={18} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  id="staff-username"
                  type="text"
                  autoComplete="username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="e.g. amaka.okafor or rn.chidinma"
                  className="w-full min-h-[48px] pl-10 pr-4 bg-[#F7F8FA] border border-slate-200 rounded-xl text-sm font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#212E61] focus:bg-white transition-colors duration-150"
                  required
                />
              </div>
            </div>

            <div>
              <label htmlFor="staff-password" className="block text-sm font-medium text-slate-700 mb-1.5">
                Password
              </label>
              <div className="relative">
                <Lock size={18} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  id="staff-password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter password"
                  className="w-full min-h-[48px] pl-10 pr-12 bg-[#F7F8FA] border border-slate-200 rounded-xl text-sm font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#212E61] focus:bg-white transition-colors duration-150"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  className="absolute right-2 top-1/2 -translate-y-1/2 min-h-[40px] min-w-[40px] flex items-center justify-center text-slate-500 hover:text-slate-800 rounded-lg"
                >
                  {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full min-h-[48px] px-6 py-3 rounded-xl bg-[#212E61] hover:bg-[#1A2550] text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#212E61] cursor-pointer"
            >
              <span>{submitting ? "Signing In..." : "Sign In to Staff Portal"}</span>
              <ArrowRight size={16} />
            </button>
          </form>

          <div className="mt-6 pt-5 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <span className="text-xs text-slate-500">Preview directly without typing:</span>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => onLoginSuccess("CAREGIVER", "amaka.okafor")}
                className="min-h-[40px] px-3.5 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-[#212E61] transition-colors whitespace-nowrap cursor-pointer"
              >
                Open Caregiver View
              </button>
              <button
                type="button"
                onClick={() => onLoginSuccess("RN_SUPERVISOR", "rn.chidinma")}
                className="min-h-[40px] px-3.5 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-[#212E61] transition-colors whitespace-nowrap cursor-pointer"
              >
                Open RN Supervisor View
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
