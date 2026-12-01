import React from "react";
import { Link } from "react-router-dom";
import MainLayout from "../../components/layout/MainLayout";
import { ShieldCheck, Lock, FileText, ArrowLeft } from "lucide-react";

export default function LegalPage({ mode }: { mode: "privacy" | "terms" }) {
  const isPrivacy = mode === "privacy";

  return (
    <MainLayout>
      <div className="pt-32 pb-24 px-6 max-w-4xl mx-auto space-y-10">
        <Link
          to="/"
          className="inline-flex items-center gap-2 text-[10px] font-black uppercase tracking-widest text-slate-500 hover:text-blue-600"
        >
          <ArrowLeft size={14} /> Return Home
        </Link>

        <div className="bg-white border border-slate-200 rounded-[2.5rem] p-8 md:p-14 shadow-sm space-y-8">
          <div className="flex items-center gap-4">
            <div className="w-14 h-14 rounded-2xl bg-[#0B1D45] text-[#C5A069] flex items-center justify-center">
              {isPrivacy ? <Lock size={28} /> : <FileText size={28} />}
            </div>
            <div>
              <p className="text-[10px] font-black uppercase tracking-[0.25em] text-[#C5A069]">
                Visiting Angels Caregivers Solutions
              </p>
              <h1 className="text-3xl font-black text-[#0B1D45] tracking-tight uppercase italic">
                {isPrivacy ? "Privacy & Data Protection" : "Terms of Care Service"}
              </h1>
            </div>
          </div>

          {isPrivacy ? (
            <div className="space-y-6 text-slate-600 text-sm leading-relaxed">
              <p>
                Visiting Angels Caregivers Solutions (VACS) protects all client, family, and caregiver records with strict role-based access rules. Only the assigned caregiver, supervising Registered Nurse, branch coordinator, and client family can access relevant care notes and visit logs.
              </p>
              <div className="p-6 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
                <h2 className="text-xs font-black uppercase tracking-widest text-[#0B1D45] flex items-center gap-2">
                  <ShieldCheck size={16} className="text-emerald-600" /> Key Privacy Commitments
                </h2>
                <ul className="list-disc pl-5 space-y-1.5 text-xs">
                  <li>Health metrics and daily visit updates are stored exclusively inside your protected VACS portal.</li>
                  <li>Passwords and two-factor security keys are protected and never shared with staff.</li>
                  <li>Families can review caregiver credentials and visit audit logs at any time.</li>
                </ul>
              </div>
            </div>
          ) : (
            <div className="space-y-6 text-slate-600 text-sm leading-relaxed">
              <p>
                VACS provides non-medical home care supervised by licensed Registered Nurses. Caregivers support daily living activities, mobility, companionship, meal preparation, and health observation updates while clinical decisions remain overseen by supervising nurses and family physicians.
              </p>
              <div className="p-6 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
                <h2 className="text-xs font-black uppercase tracking-widest text-[#0B1D45] flex items-center gap-2">
                  <ShieldCheck size={16} className="text-blue-600" /> Service Agreement Highlights
                </h2>
                <ul className="list-disc pl-5 space-y-1.5 text-xs">
                  <li>All caregiver schedules and payments must be processed through VACS to maintain care coverage and supervision.</li>
                  <li>Hospital Standby reduces ongoing billing to 25% while keeping your assigned caregiver reserved during hospital stays.</li>
                  <li>Urgent care concerns can be escalated directly through the Client Portal for nurse follow-up.</li>
                </ul>
              </div>
            </div>
          )}
        </div>
      </div>
    </MainLayout>
  );
}
