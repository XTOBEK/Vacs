import React, { useState } from "react";

interface CeoTask {
  id: string;
  text: string;
  desc: string;
  status: "COMPLETED" | "PENDING";
  category: string;
}

const DEFAULT_CEO_TASKS: CeoTask[] = [
  {
    id: "sovereign-auth",
    text: "Super Admin Gate & Unified Login Credentials",
    desc: "Verified email/password login (princewill.iwuoha@gmail.com / princewill.iwuoha) across Firebase Auth and local SQLite fallback.",
    status: "COMPLETED",
    category: "Auth",
  },
  {
    id: "two-factor-auth",
    text: "Optional TOTP 2FA, Backup Codes & Remote Disable",
    desc: "Fixed otplib v13 integration, backup code consumption, and Super Admin remote 2FA disable persisted via Firestore.",
    status: "COMPLETED",
    category: "Security",
  },
  {
    id: "rbac-portals",
    text: "Role Portals, Scheduling, LMS & Compliance Ledgers",
    desc: "Admin, Super Admin, RN Supervisor, Caregiver, and Client/Family portals wired to live Firestore collections with strike tracking.",
    status: "COMPLETED",
    category: "Operations",
  },
  {
    id: "cms-legal",
    text: "Dynamic CMS, Legal Pages & Unified Navigation",
    desc: "Removed split-brain routes and orphan pages; wired /privacy, /terms, and /superadmin/cms to live content.",
    status: "COMPLETED",
    category: "CMS",
  },
  {
    id: "firestore-rules",
    text: "Hardened & Deployed Firestore Security Rules",
    desc: "Updated self-service 2FA field permissions with strict role immutability, linted cleanly, and deployed live.",
    status: "COMPLETED",
    category: "Security",
  },
  {
    id: "payment-webhooks",
    text: "Live Paystack & Flutterwave Checkout Webhooks",
    desc: "Ledgers and invoices persist to Firestore, but real payment checkout modals and verified server webhook keys (PAYSTACK_SECRET_KEY / FLW_SECRET_KEY) are not yet connected.",
    status: "PENDING",
    category: "Missing Node",
  },
  {
    id: "impersonation-iam",
    text: "Super Admin Live Impersonation (Firebase IAM Upgrade)",
    desc: "Impersonation endpoints are in place, but Firebase createCustomToken requires upgrading from Starter Tier to a user-owned Blaze project with Service Account Token Creator IAM.",
    status: "PENDING",
    category: "Missing Node",
  },
  {
    id: "cloud-storage",
    text: "Cloud Storage Binary File & Document Uploads",
    desc: "Care Kit verification and applicant files record metadata in Firestore; Firebase Storage bucket upload handlers are not yet wired.",
    status: "PENDING",
    category: "Missing Node",
  },
  {
    id: "messaging-alerts",
    text: "Automated Transactional Email & SMS Notifications",
    desc: "In-app notifications are live; external Email (Resend) and SMS (Termii) dispatch triggers for invoices and shift alerts are not yet connected.",
    status: "PENDING",
    category: "Missing Node",
  },
  {
    id: "vercel-env-tests",
    text: "Vercel Production Env Sync & Automated Rules Emulator Tests",
    desc: "Sync VITE_FIREBASE_* and GEMINI_API_KEY in Vercel for visitingangels.com.ng and add runnable firestore.rules.test.ts emulator tests.",
    status: "PENDING",
    category: "Deployment",
  },
];

const STORAGE_KEY = "vacs_ceo_tasks_v2";

export default function CeoTodoList() {
  const [ceoTasks, setCeoTasks] = useState<CeoTask[]>(() => {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch (e) {
        console.warn("Could not load CEO tasks:", e);
      }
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
    localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
  };

  const completedCount = ceoTasks.filter((t) => t.status === "COMPLETED").length;
  const percent = Math.round((completedCount / ceoTasks.length) * 100);

  return (
    <div id="ceo-priority-checklist" className="bg-slate-900 border border-white/10 text-white rounded-[3rem] p-8 md:p-10 mt-10 shadow-2xl relative overflow-hidden">
      <div className="absolute top-0 right-0 w-80 h-80 bg-blue-500/10 rounded-full blur-3xl pointer-events-none"></div>

      <div className="relative z-10 font-sans">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6 mb-8 border-b border-white/5 pb-8">
          <div>
            <div className="flex items-center gap-3 mb-3">
              <span className="px-3 py-1 bg-[#CEA663] text-[#212E61] text-[9px] font-black rounded-lg uppercase tracking-[0.2em] font-sans">
                CEO Operational Board
              </span>
              <span className="text-slate-400 text-[10px] font-extrabold uppercase tracking-widest font-mono">
                Verified Build Status & Missing Nodes
              </span>
            </div>
            <h3 className="text-3xl font-black tracking-tighter uppercase italic text-white font-sans">
              CEO Priority Checklist
            </h3>
            <p className="text-slate-400 text-xs font-medium mt-2 leading-relaxed max-w-xl font-sans">
              Verified built capabilities and actual remaining unbuilt nodes for Princewill Iwuoha. Click any card to toggle status.
            </p>
          </div>

          <div className="text-left shrink-0 bg-white/5 border border-white/10 px-8 py-5 rounded-3xl min-w-[180px]">
            <p className="text-[10px] font-black text-[#CEA663] uppercase tracking-widest mb-1 font-mono">
              Progress Metric
            </p>
            <p className="text-4xl font-black text-white tracking-tighter font-mono">
              {percent}% <span className="text-sm text-slate-400 uppercase font-bold tracking-widest font-sans">Done</span>
            </p>
            <div className="w-full h-1.5 bg-white/10 rounded-full mt-2 overflow-hidden">
              <div
                className="h-full bg-[#CEA663] transition-[width] duration-200"
                style={{ width: `${percent}%` }}
              ></div>
            </div>
          </div>
        </div>

        <div className="grid md:grid-cols-2 gap-6 font-sans">
          {ceoTasks.map((task) => {
            const isCompleted = task.status === "COMPLETED";
            return (
              <div
                key={task.id}
                onClick={() => toggleTask(task.id)}
                className={`p-6 rounded-2xl border transition-colors duration-150 cursor-pointer flex gap-4 items-start select-none text-left group ${
                  isCompleted
                    ? "bg-white/5 border-emerald-500/20 hover:border-emerald-500/30 shadow-lg shadow-emerald-500/5"
                    : "bg-white/5 border-white/5 hover:bg-white/10 hover:border-white/10"
                }`}
              >
                <div className="pt-1 shrink-0">
                  <div
                    className={`w-5 h-5 rounded flex items-center justify-center border transition-colors duration-150 ${
                      isCompleted
                        ? "bg-emerald-500 border-emerald-500 text-slate-900"
                        : "border-slate-500 group-hover:border-[#CEA663]"
                    }`}
                  >
                    {isCompleted && (
                      <svg
                        xmlns="http://www.w3.org/2000/svg"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="4"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        className="w-3.5 h-3.5"
                      >
                        <polyline points="20 6 9 17 4 12" />
                      </svg>
                    )}
                  </div>
                </div>

                <div className="flex-1">
                  <div className="flex items-center gap-2 flex-wrap mb-1">
                    <h4
                      className={`text-sm font-black tracking-tight ${
                        isCompleted ? "text-slate-400 line-through decoration-slate-600" : "text-white"
                      }`}
                    >
                      {task.text}
                    </h4>
                    <span
                      className={`px-2 py-0.5 rounded text-[8px] font-black uppercase tracking-wider ${
                        isCompleted
                          ? "bg-emerald-500/10 text-emerald-400 border border-emerald-500/20"
                          : "bg-amber-500/10 text-amber-400 border border-amber-500/20"
                      }`}
                    >
                      {task.status}
                    </span>
                    <span className="text-[9px] font-mono text-slate-500 uppercase tracking-wider bg-white/5 px-1.5 py-0.5 rounded">
                      {task.category}
                    </span>
                  </div>
                  <p className="text-slate-400 text-xs leading-relaxed opacity-90">
                    {task.desc}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
