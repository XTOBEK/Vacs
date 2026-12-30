import React from "react";
import { Link } from "react-router-dom";
import MainLayout from "../../components/layout/MainLayout";
import { SEOHead } from "../../components/SEOHead";
import { ShieldCheck, Lock, FileText, ArrowLeft } from "lucide-react";

export default function LegalPage({ mode }: { mode: "privacy" | "terms" }) {
  const isPrivacy = mode === "privacy";

  return (
    <MainLayout>
      <SEOHead
        title={
          isPrivacy
            ? "Privacy & Data Protection Policy | VACS Nigeria"
            : "Terms of Non-Medical Care Service | VACS Nigeria"
        }
        description={
          isPrivacy
            ? "Read how Visiting Angels Caregivers Solutions protects family, client, and caregiver records in Nigeria."
            : "Review the terms for VACS non-medical daily living support, live-in schedules, and service standards in Nigeria."
        }
        canonicalPath={isPrivacy ? "/privacy" : "/terms"}
      />
      <div className="pt-20 sm:pt-24 lg:pt-32 pb-20 px-4 sm:px-6 lg:px-8 max-w-4xl mx-auto space-y-6">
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
                Visiting Angels Caregivers Solutions (VACS) protects client, family, and caregiver records with strict access rules. Only your assigned caregiver, RN Supervisor, coordinator, and authorized family can view visit notes.
              </p>
              <div className="p-5 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] space-y-2.5">
                <h2 className="text-sm font-bold text-[#212E61] flex items-center gap-2">
                  <ShieldCheck size={17} className="text-[#86602B]" /> Key Privacy Commitments
                </h2>
                <ul className="list-disc pl-5 space-y-1.5 text-sm text-[#667085]">
                  <li>Daily visit notes and wellness checks stay inside your private VACS portal.</li>
                  <li>Passwords and login keys stay private and are never shared.</li>
                  <li>Families can inspect caregiver ID records and visit logs any time.</li>
                </ul>
              </div>
            </div>
          ) : (
            <div className="space-y-5 text-[#263044] text-sm leading-relaxed">
              <p>
                VACS provides <strong>non-medical home care</strong> and care coordination. Caregivers assist with Activities of Daily Living (ADLs) including meals, bathing, mobility, errands, and companionship, supported by RN Supervisors who guide care quality, caregiver coaching, and safety escalations.
              </p>
              <div className="p-4 rounded-xl bg-[#F7F0E4]/70 border border-[#CEA663]/40 text-xs sm:text-sm text-[#263044]">
                <strong>Non-Medical Care Notice:</strong> VACS is not a hospital, clinic, convalescent facility, or licensed medical practice and does not provide clinical diagnosis, medical treatment, or emergency clinical care. Clinical care always remains with your personal physician, nurse, or preferred hospital.
              </div>
              <div className="p-5 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] space-y-2.5">
                <h2 className="text-sm font-bold text-[#212E61] flex items-center gap-2">
                  <ShieldCheck size={17} className="text-[#212E61]" /> Service Agreement Highlights
                </h2>
                <ul className="list-disc pl-5 space-y-1.5 text-sm text-[#667085]">
                  <li>All visits and payments go through VACS to maintain care quality and safety oversight.</li>
                  <li>Hospital Standby drops billing to 25% while saving your assigned caregiver.</li>
                  <li>Urgent health concerns escalate straight to your personal doctor, nurse, or preferred hospital.</li>
                </ul>
              </div>
            </div>
          )}
        </div>
      </div>
    </MainLayout>
  );
}
