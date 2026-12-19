import React, { useEffect, useState, useRef, useCallback } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { Clock, ShieldAlert, LogOut, CheckCircle2 } from "lucide-react";
import { Button } from "../ui/Button";

interface AutoLogoutManagerProps {
  user: any;
  onLogout: () => Promise<void> | void;
  warningDurationSeconds?: number;
}

export const AUTO_LOGOUT_STORAGE_KEY = "vacs_auto_logout_minutes";
export const AUTO_LOGOUT_EVENT_KEY = "vacs_auto_logout_settings_changed";
export const DEFAULT_TIMEOUT_MINUTES = 240;

export function getAutoLogoutMinutes(): number {
  if (typeof window === "undefined") return DEFAULT_TIMEOUT_MINUTES;
  const raw = localStorage.getItem(AUTO_LOGOUT_STORAGE_KEY);
  const parsed = parseInt(raw || "", 10);
  if ([15, 30, 60, 120, 240, 480].includes(parsed)) return parsed;
  return DEFAULT_TIMEOUT_MINUTES;
}

export function setAutoLogoutMinutes(minutes: number): void {
  if (typeof window === "undefined") return;
  localStorage.setItem(AUTO_LOGOUT_STORAGE_KEY, String(minutes));
  window.dispatchEvent(new CustomEvent(AUTO_LOGOUT_EVENT_KEY, { detail: { minutes } }));
}

export default function AutoLogoutManager({
  user,
  onLogout,
  warningDurationSeconds = 60,
}: AutoLogoutManagerProps) {
  const navigate = useNavigate();
  const location = useLocation();

  const [timeoutMinutes, setTimeoutMinutes] = useState<number>(getAutoLogoutMinutes);
  const [showWarning, setShowWarning] = useState(false);
  const [secondsRemaining, setSecondsRemaining] = useState<number>(warningDurationSeconds);

  const lastActivityRef = useRef<number>(Date.now());
  const onLogoutRef = useRef(onLogout);
  const navigateRef = useRef(navigate);
  const pathnameRef = useRef(location.pathname);

  useEffect(() => {
    onLogoutRef.current = onLogout;
  }, [onLogout]);

  useEffect(() => {
    navigateRef.current = navigate;
  }, [navigate]);

  useEffect(() => {
    pathnameRef.current = location.pathname;
  }, [location.pathname]);

  // Reset inactivity timer whenever a user signs in or switches accounts
  useEffect(() => {
    lastActivityRef.current = Date.now();
    setShowWarning(false);
    setSecondsRemaining(warningDurationSeconds);
  }, [user?.uid, warningDurationSeconds]);

  // Sync preference if updated from Settings
  useEffect(() => {
    const handleSettingsChange = (e: any) => {
      const newMinutes = e?.detail?.minutes || getAutoLogoutMinutes();
      setTimeoutMinutes(newMinutes);
      lastActivityRef.current = Date.now();
      setShowWarning(false);
    };

    window.addEventListener(AUTO_LOGOUT_EVENT_KEY, handleSettingsChange);
    window.addEventListener("storage", handleSettingsChange);
    return () => {
      window.removeEventListener(AUTO_LOGOUT_EVENT_KEY, handleSettingsChange);
      window.removeEventListener("storage", handleSettingsChange);
    };
  }, []);

  const resetActivity = useCallback(() => {
    lastActivityRef.current = Date.now();
    setShowWarning(false);
  }, []);

  // Activity listeners
  useEffect(() => {
    if (!user?.uid) return;

    let throttleTimeout: ReturnType<typeof setTimeout> | null = null;
    const handleUserInteraction = () => {
      lastActivityRef.current = Date.now();
      if (!throttleTimeout) {
        throttleTimeout = setTimeout(() => {
          lastActivityRef.current = Date.now();
          throttleTimeout = null;
        }, 1000);
      }
    };

    const events = ["mousemove", "mousedown", "keydown", "touchstart", "scroll", "click"];
    events.forEach((evt) => window.addEventListener(evt, handleUserInteraction, { passive: true }));

    return () => {
      events.forEach((evt) => window.removeEventListener(evt, handleUserInteraction));
      if (throttleTimeout) clearTimeout(throttleTimeout);
    };
  }, [user?.uid]);

  // Inactivity ticker
  useEffect(() => {
    if (!user?.uid) {
      setShowWarning(false);
      return;
    }

    const checkIntervalMs = 1000;
    const totalTimeoutMs = timeoutMinutes * 60 * 1000;
    const warningThresholdMs = totalTimeoutMs - warningDurationSeconds * 1000;

    const intervalId = setInterval(() => {
      const now = Date.now();
      const elapsed = now - lastActivityRef.current;

      if (elapsed >= totalTimeoutMs) {
        // Expired! Execute logout
        clearInterval(intervalId);
        setShowWarning(false);

        // Determine appropriate login destination
        const path = pathnameRef.current.toLowerCase();
        let redirectTarget = "/login?reason=inactivity";
        if (path.includes("superadmin")) {
          redirectTarget = "/login/superadmin?reason=inactivity";
        } else if (path.includes("/admin/hr") || path.startsWith("/hr")) {
          redirectTarget = "/login/hr?reason=inactivity";
        } else if (path.includes("coordinator") || path.includes("admin")) {
          redirectTarget = "/login/coordinator?reason=inactivity";
        } else if (path.includes("rn")) {
          redirectTarget = "/login/rn-supervisor?reason=inactivity";
        } else if (path.includes("student")) {
          redirectTarget = "/login/student?reason=inactivity";
        } else if (path.includes("client")) {
          redirectTarget = "/client-login?reason=inactivity";
        } else if (path.includes("caregiver")) {
          redirectTarget = "/login/caregiver?reason=inactivity";
        }

        try {
          onLogoutRef.current();
        } finally {
          navigateRef.current(redirectTarget, { replace: true });
        }
        return;
      }

      if (elapsed >= warningThresholdMs) {
        const remainingMs = Math.max(0, totalTimeoutMs - elapsed);
        const remSec = Math.ceil(remainingMs / 1000);
        setSecondsRemaining(remSec);
        setShowWarning(true);
      } else {
        setShowWarning(false);
      }
    }, checkIntervalMs);

    return () => clearInterval(intervalId);
  }, [user?.uid, timeoutMinutes, warningDurationSeconds]);

  const handleManualSignOut = async () => {
    setShowWarning(false);
    await onLogoutRef.current();
    navigateRef.current("/login", { replace: true });
  };

  if (!user || !showWarning) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="inactivity-warning-title"
      className="fixed inset-0 z-50 bg-[#212E61]/65 backdrop-blur-xs flex items-center justify-center p-4"
    >
      <div className="bg-white rounded-2xl border border-[#E6EAF0] max-w-md w-full p-6 sm:p-7 space-y-5 shadow-2xl animate-in fade-in zoom-in-95 duration-200">
        <div className="flex items-start gap-3.5">
          <div className="w-12 h-12 rounded-xl bg-[#FEF3C7] border border-[#FDE68A] text-[#92400E] flex items-center justify-center shrink-0">
            <Clock size={24} />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-bold uppercase tracking-wider text-[#92400E]">
              Security Inactivity Notice
            </p>
            <h2 id="inactivity-warning-title" className="text-lg font-bold text-[#212E61] mt-0.5">
              Are you still there?
            </h2>
          </div>
        </div>

        <p className="text-sm text-[#475569] leading-relaxed">
          For your security, your session will automatically end in{" "}
          <span className="font-bold text-[#92400E] tabular-nums">
            {secondsRemaining} {secondsRemaining === 1 ? "second" : "seconds"}
          </span>{" "}
          due to inactivity.
        </p>

        {/* Visual Countdown Progress Bar */}
        <div className="w-full bg-[#E6EAF0] rounded-full h-2 overflow-hidden">
          <div
            className="bg-[#CEA663] h-2 rounded-full transition-all duration-1000 ease-linear"
            style={{
              width: `${Math.min(100, Math.max(0, (secondsRemaining / warningDurationSeconds) * 100))}%`,
            }}
          />
        </div>

        <div className="flex flex-col sm:flex-row gap-2.5 pt-2">
          <Button
            type="button"
            variant="gold"
            onClick={resetActivity}
            className="flex-1 h-11 rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5"
          >
            <CheckCircle2 size={16} />
            <span>Stay Signed In</span>
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={handleManualSignOut}
            className="flex-1 h-11 rounded-xl text-xs sm:text-sm font-semibold text-[#475569] hover:text-[#991B1B] flex items-center justify-center gap-1.5"
          >
            <LogOut size={15} />
            <span>Sign Out Now</span>
          </Button>
        </div>
      </div>
    </div>
  );
}
