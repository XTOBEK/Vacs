import React, { useState } from "react";
import { Check, RotateCcw } from "lucide-react";

interface CeoTask {
  id: string;
  text: string;
  desc: string;
  status: "COMPLETED" | "PENDING";
  category: "Working" | "Needs Module" | "Needs Keys" | "Needs Attention";
  area: string;
}

const DEFAULT_CEO_TASKS: CeoTask[] = [
  {
    id: "sovereign-auth",
    text: "Super Admin Gate & Multi-Role Portals",
    desc: "Verified email login and isolated role dashboards for Super Admin, RN Supervisor, Branch Coordinator, Caregiver, and Client/Family.",
    status: "COMPLETED",
    category: "Working",
    area: "Auth & Roles",
  },
  {
    id: "two-factor-auth",
    text: "Optional TOTP 2FA, Backup Codes & Remote Reset",
    desc: "Authenticator app pairing, backup code verification, and Super Admin remote 2FA disable saved in Firestore.",
    status: "COMPLETED",
    category: "Working",
    area: "Security",
  },
  {
    id: "firestore-rules",
    text: "Hardened Firestore Rules & Server Role Checks",
    desc: "Deployed rules enforcing role immutability, self-service 2FA safety, and server-side exam key protection.",
    status: "COMPLETED",
    category: "Working",
    area: "Security",
  },
  {
    id: "three-stage-intake",
    text: "3-Stage Intake, Care Assessments & Active Clients",
    desc: "Separated Applicant & Enrollment Intake (Clients vs Careers) from Client Care Assessments and Active Clients across dashboards.",
    status: "COMPLETED",
    category: "Working",
    area: "Operations",
  },
  {
    id: "tiered-academy-coord",
    text: "Tiered VACS Academy & Coordinator Track",
    desc: "4-tier caregiver syllabus (HCA I/II, SCA I/II), 48-hour exam cooldowns, RN/Super Admin promotion desk, and Coordinator Operations Playbook.",
    status: "COMPLETED",
    category: "Working",
    area: "Academy",
  },
  {
    id: "certificates-verify",
    text: "Staff Certificates & Public Verification Portal",
    desc: "Multi-role clearance workflow (RN + Coordinator approval, Super Admin download gate) with live public lookup at /verify.",
    status: "COMPLETED",
    category: "Working",
    area: "Credentials",
  },
  {
    id: "wat-shifts-sbar",
    text: "12-Hour WAT Shift Locks, Care Logs & Nurse Eunice SBAR",
    desc: "Single-staff shift concurrency, Day-7 live-in rotation reminders, live camera proof enforcement, and Gemini SBAR coaching.",
    status: "COMPLETED",
    category: "Working",
    area: "Care Ops",
  },
  {
    id: "dashboard-arrangement",
    text: "Dashboard Arrangement & Role-Accurate Quick Actions",
    desc: "Added Active Clients to Super Admin, aligned RN and Coordinator action routes, and placed this status checklist on Super Admin Overview.",
    status: "COMPLETED",
    category: "Working",
    area: "Dashboards",
  },
  {
    id: "payment-webhooks",
    text: "Live Paystack & Flutterwave Checkout Webhooks",
    desc: "Invoices and Care Plan estimates persist cleanly, but live checkout modals and webhook keys (PAYSTACK_SECRET_KEY / FLW_SECRET_KEY) still need connecting.",
    status: "PENDING",
    category: "Needs Keys",
    area: "Billing",
  },
  {
    id: "caregiver-payout-transfers",
    text: "Automated Caregiver Bank Payout Disbursements",
    desc: "Payroll calculation and Bank Payout Vault verification are built; automated bank transfer disbursements via Paystack Transfers API still need a payout module.",
    status: "PENDING",
    category: "Needs Module",
    area: "Payroll",
  },
  {
    id: "cloud-storage",
    text: "Firebase Cloud Storage Binary Upload Handlers",
    desc: "Care Kit verification and KYC forms store metadata; direct photo and ID document uploads to a Firebase Storage bucket still need wiring.",
    status: "PENDING",
    category: "Needs Module",
    area: "Files & KYC",
  },
  {
    id: "messaging-alerts",
    text: "Automated Email & SMS Notifications (Resend / Termii)",
    desc: "In-app notifications and Emergency Broadcasts work; external Email and SMS triggers for invoices, shift alerts, and onboarding updates need API keys.",
    status: "PENDING",
    category: "Needs Module",
    area: "Messaging",
  },
  {
    id: "impersonation-iam",
    text: "Super Admin Live Session Impersonation (Blaze IAM)",
    desc: "Audit Switcher preview works safely; full Firebase custom-token session swap requires upgrading to a Blaze project with Token Creator IAM permissions.",
    status: "PENDING",
    category: "Needs Attention",
    area: "Auth & IAM",
  },
  {
    id: "vercel-env-tests",
    text: "Production Env Sync & Firestore Emulator Tests",
    desc: "Confirm all VITE_FIREBASE_* and GEMINI_API_KEY variables on visitingangels.com.ng and add automated firestore.rules emulator tests.",
    status: "PENDING",
    category: "Needs Attention",
    area: "Deployment",
  },
];

const STORAGE_KEY = "vacs_ceo_tasks_v3";

export default function CeoTodoList() {
  const [filterMode, setFilterMode] = useState<"ALL" | "PENDING" | "COMPLETED">("ALL");
  const [ceoTasks, setCeoTasks] = useState<CeoTask[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch (e) {
      console.warn("Could not load CEO tasks:", e);
    }
    return DEFAULT_CEO_TASKS;
  });

  const toggleTask = (taskId: string) => {
    const updated = ceoTasks.map((t) => {
      if (t.id === taskId) {
        return {
          ...t,
          status: t.status === "COMPLETED" ? ("PENDING" as const) : ("COMPLETED" as const),
        };
      }
      return t;
    });
    setCeoTasks(updated);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
    } catch {
      // ignore storage quota errors
    }
  };

  const resetDefaults = () => {
    setCeoTasks(DEFAULT_CEO_TASKS);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(DEFAULT_CEO_TASKS));
    } catch {
      // ignore storage errors
    }
  };

  const completedCount = ceoTasks.filter((t) => t.status === "COMPLETED").length;
  const pendingCount = ceoTasks.length - completedCount;
  const percent = Math.round((completedCount / ceoTasks.length) * 100);

  const visibleTasks = ceoTasks.filter((t) =>
    filterMode === "ALL" ? true : t.status === filterMode
  );

  return (
    <section
      id="ceo-priority-checklist"
      className="bg-white border border-[#E6EAF0] rounded-2xl p-5 sm:p-6 shadow-xs space-y-5 font-sans"
    >
      {/* Header Row */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-5 border-b border-[#E6EAF0]">
        <div className="space-y-1 min-w-0">
          <p className="text-xs font-bold uppercase tracking-wider text-[#86602B]">
            CEO Operational Checklist · Verified Status &amp; Missing Modules
          </p>
          <h3 className="text-xl sm:text-2xl font-bold text-[#212E61] tracking-tight">
            Platform Readiness &amp; Attention Tracker
          </h3>
          <p className="text-xs sm:text-sm text-[#667085] max-w-2xl leading-relaxed">
            Shows what is currently working in production vs. modules, payment keys, and deployment items that still need attention. Click any item to toggle status.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <div className="px-4 py-3 rounded-xl bg-[#212E61] text-white min-w-[175px]">
            <p className="text-[11px] font-semibold text-[#CEA663] uppercase tracking-wider">
              Build Readiness
            </p>
            <div className="flex items-baseline justify-between gap-3 mt-0.5">
              <span className="text-2xl font-extrabold tabular-nums">{percent}%</span>
              <span className="text-xs text-[#A3C7CF] tabular-nums">
                {completedCount}/{ceoTasks.length} Ready
              </span>
            </div>
            <div className="w-full h-1.5 bg-white/15 rounded-full mt-2 overflow-hidden">
              <div
                className="h-full bg-[#CEA663] transition-[width] duration-200"
                style={{ width: `${percent}%` }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5 p-1 bg-[#F1F5F9] rounded-xl">
          {[
            { key: "ALL" as const, label: `All (${ceoTasks.length})` },
            { key: "PENDING" as const, label: `Needs Module / Attention (${pendingCount})` },
            { key: "COMPLETED" as const, label: `Working (${completedCount})` },
          ].map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setFilterMode(tab.key)}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                filterMode === tab.key
                  ? "bg-[#212E61] text-white"
                  : "text-[#667085] hover:text-[#263044]"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={resetDefaults}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold text-[#667085] hover:text-[#212E61] hover:bg-[#F7F8FA] transition-colors cursor-pointer"
          title="Restore latest verified audit status"
        >
          <RotateCcw size={13} />
          <span>Sync Latest Audit</span>
        </button>
      </div>

      {/* Checklist Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
        {visibleTasks.map((task) => {
          const isCompleted = task.status === "COMPLETED";
          return (
            <button
              key={task.id}
              type="button"
              onClick={() => toggleTask(task.id)}
              className={`text-left p-4 rounded-xl border transition-colors flex gap-3.5 items-start cursor-pointer ${
                isCompleted
                  ? "bg-[#F7F8FA] border-[#E6EAF0] hover:border-[#059669]/40"
                  : "bg-[#FFFBEB]/60 border-[#FDE68A] hover:border-[#D97706]"
              }`}
            >
              <div
                className={`mt-0.5 w-5 h-5 rounded-md flex items-center justify-center border shrink-0 transition-colors ${
                  isCompleted
                    ? "bg-[#059669] border-[#059669] text-white"
                    : "bg-white border-[#D97706] text-transparent"
                }`}
              >
                {isCompleted && <Check size={13} strokeWidth={3} />}
              </div>

              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4
                    className={`text-sm font-bold leading-snug ${
                      isCompleted ? "text-[#212E61]" : "text-[#92400E]"
                    }`}
                  >
                    {task.text}
                  </h4>
                </div>
                <p className="text-[11px] font-semibold text-[#667085]">
                  {task.area} · {isCompleted ? "Working" : task.category}
                </p>
                <p className="text-xs text-[#475569] leading-relaxed">{task.desc}</p>
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
}
