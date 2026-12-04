import React from "react";
import { Link } from "react-router-dom";
import MainLayout from "../../components/layout/MainLayout";
import { ShieldCheck, Lock, FileText, ArrowLeft } from "lucide-react";

export default function LegalPage({ mode }: { mode: "privacy" | "terms" }) {
  const isPrivacy = mode === "privacy";

  return (
    <MainLayout>
      <div className="pt-28 sm:pt-32 pb-20 px-4 sm:px-6 lg:px-8 max-w-4xl mx-auto space-y-6">
        <Link
          to="/"
          className="inline-flex items-center gap-2 text-xs font-semibold text-[#667085] hover:text-[#212E61] py-2"
        >
          <ArrowLeft size={14} /> Return Home
        </Link>

        <div className="bg-white border border-[#E6EAF0] rounded-2xl p-6 sm:p-10 shadow-sm space-y-6">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-xl bg-[#212E61] text-[#CEA663] flex items-center justify-center shrink-0">
              {isPrivacy ? <Lock size={24} /> : <FileText size={24} />}
            </div>
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-[#86602B]">
                Visiting Angels Caregivers Solutions
              </p>
              <h1 className="text-2xl sm:text-3xl font-bold text-[#212E61] tracking-tight">
                {isPrivacy ? "Privacy & Data Protection" : "Terms of Care Service"}
              </h1>
            </div>
          </div>

          {isPrivacy ? (
            <div className="space-y-5 text-[#263044] text-sm leading-relaxed">
              <p>
                Visiting Angels Caregivers Solutions (VACS) protects client, family, and caregiver records with strict access rules. Only your assigned caregiver, supervising Registered Nurse, coordinator, and family can view visit notes.
              </p>
              <div className="p-5 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] space-y-2.5">
                <h2 className="text-sm font-bold text-[#212E61] flex items-center gap-2">
                  <ShieldCheck size={17} className="text-[#86602B]" /> Key Privacy Commitments
                </h2>
                <ul className="list-disc pl-5 space-y-1.5 text-sm text-[#667085]">
                  <li>Daily visit notes and wellness checks stay inside your private VACS portal.</li>
                  <li>Passwords and two-step login keys stay private and are never shared.</li>
                  <li>Families can inspect caregiver ID records and visit logs any time.</li>
                </ul>
              </div>
            </div>
          ) : (
            <div className="space-y-5 text-[#263044] text-sm leading-relaxed">
              <p>
                VACS gives non-medical home care guided by licensed Registered Nurses. Caregivers help with meals, bathing, moving around, friendly company, and wellness checks. Medical care always stays with your personal nurse or preferred hospital.
              </p>
              <div className="p-5 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] space-y-2.5">
                <h2 className="text-sm font-bold text-[#212E61] flex items-center gap-2">
                  <ShieldCheck size={17} className="text-[#212E61]" /> Service Agreement Highlights
                </h2>
                <ul className="list-disc pl-5 space-y-1.5 text-sm text-[#667085]">
                  <li>All visits and payments go through VACS to keep nurse oversight active.</li>
                  <li>Hospital Standby drops billing to 25% while saving your assigned caregiver.</li>
                  <li>Urgent care concerns escalate straight to your nurse or preferred hospital.</li>
                </ul>
              </div>
            </div>
          )}
        </div>
      </div>
    </MainLayout>
  );
}
