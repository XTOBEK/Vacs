import React from "react";
import { Link } from "react-router-dom";
import { Stethoscope, Heart, UserPlus, Users, ArrowRight, ShieldCheck } from "lucide-react";
import MainLayout from "../../components/layout/MainLayout";
import { Button } from "../../components/ui/Button";

export default function CareersPage() {
  const roles = [
    {
      title: "Home Care Assistant I (HCA I)",
      role: "HCA_I",
      badge: "Entry Care · 1.00x",
      desc: "Provide warm daily living support — companionship, meal reheating, light home tidying, and friendly check-ins overseen by an RN Supervisor.",
      icon: UserPlus,
    },
    {
      title: "Home Care Assistant II (HCA II)",
      role: "HCA_II",
      badge: "Mobility & Tier 5 · 1.15x",
      desc: "Support clients with safe transfers, bathing, daily wellness logging, and qualified Tier 5 Call-In 24-hour live-in surge shifts.",
      icon: UserPlus,
    },
    {
      title: "Senior Care Assistant I (SCA I)",
      role: "SCA_I",
      badge: "Senior & Live-In · 1.30x",
      desc: "Lead extended 12-hour shifts and 7-day rotated 24-hour live-in home support for clients experiencing sudden mobility flare-ups.",
      icon: Heart,
    },
    {
      title: "Senior Care Assistant II (SCA II)",
      role: "SCA_II",
      badge: "Lead Caregiver · 1.45x",
      desc: "Highest caregiver grade for complex 24/7 non-medical care, Mind Jog routines, family coordination, and live-in rotation leadership.",
      icon: Heart,
    },
    {
      title: "Registered Nurse Supervisor (RN)",
      role: "RN",
      badge: "Care Oversight",
      desc: "Lead home care assessments, review caregiver wellness logs, verify field qualifications, and guide safe non-medical home care plans.",
      icon: Stethoscope,
    },
    {
      title: "Branch Coordinator",
      role: "COORDINATOR",
      badge: "Hub Operations",
      desc: "Coordinate caregiver dispatch, 7-day rotation schedules, and local family communication across our Owerri, Lagos, Abuja, and Port Harcourt hubs.",
      icon: Users,
    },
  ];

  return (
    <MainLayout>
      <div className="min-h-screen bg-[#F8FAFC] pt-28 pb-20 px-4 sm:px-6 font-sans text-[#1E293B]">
        <div className="max-w-5xl mx-auto space-y-10">
          {/* Switch notice for families seeking care */}
          <div className="bg-white border border-[#E2E8F0] rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <p className="text-xs sm:text-sm text-[#475569] font-medium">
              <span className="font-semibold text-[#1E293B]">Careers Portal:</span> This page is for caregivers, nurses, and coordinators applying to work with VACS. Looking to arrange home care for a loved one?
            </p>
            <Link to="/enroll" className="shrink-0">
              <Button variant="outline" className="h-10 px-4 rounded-xl text-xs font-semibold">
                Enroll for Home Care &rarr;
              </Button>
            </Link>
          </div>

          {/* Hero */}
          <div className="text-center space-y-3 max-w-3xl mx-auto">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#E0F2FE] text-[#0F4C5C] border border-[#BAE6FD] text-xs font-semibold">
              <ShieldCheck size={14} /> VACS Staff Recruitment &amp; Onboarding
            </span>
            <h1 className="text-3xl sm:text-5xl font-bold tracking-tight text-[#1E293B]">
              Build a Trusted Care Career with VACS
            </h1>
            <p className="text-sm sm:text-base text-[#475569] leading-relaxed">
              Apply to join Visiting Angels Caregivers Solutions across Nigeria. Select a role below to submit your personal profile, bank account, Nigerian KYC (NIN, BVN masked, O'Level, JAMB), and two guarantors.
            </p>
          </div>

          {/* Role Cards */}
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
            {roles.map((r) => (
              <div
                key={r.role}
                className="bg-white border border-[#E2E8F0] p-6 sm:p-7 rounded-2xl hover:border-[#0F4C5C] hover:shadow-md transition-all flex flex-col justify-between gap-6 min-w-0"
              >
                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-3">
                    <div className="w-12 h-12 bg-[#E0F2FE] text-[#0F4C5C] rounded-xl flex items-center justify-center shrink-0">
                      <r.icon size={24} />
                    </div>
                    <span className="px-3 py-1 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] text-xs font-semibold text-[#475569] tabular-nums">
                      {r.badge}
                    </span>
                  </div>
                  <div>
                    <h2 className="text-lg font-bold text-[#1E293B]">{r.title}</h2>
                    <p className="text-sm text-[#475569] leading-relaxed mt-2">{r.desc}</p>
                  </div>
                </div>

                <Link to={`/careers/apply?role=${r.role}`}>
                  <Button className="w-full h-11 rounded-xl bg-[#0F4C5C] hover:bg-[#0B3945] text-white text-sm font-semibold gap-2">
                    Apply for {r.role.replace("_", " ")} <ArrowRight size={16} />
                  </Button>
                </Link>
              </div>
            ))}
          </div>

          {/* Integrity Callout */}
          <div className="p-6 sm:p-10 bg-[#0F4C5C] rounded-2xl text-white flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="space-y-2 max-w-2xl">
              <h3 className="text-xl sm:text-2xl font-bold tracking-tight">
                Transparent Screening &amp; Fair Onboarding
              </h3>
              <p className="text-sm text-teal-100 leading-relaxed">
                Every staff application starts in Pending Review while our Registered Nurse Supervisor checks care qualifications and Super Admin verifies your Nigerian KYC and guarantors.
              </p>
            </div>
            <Link to="/careers/apply?role=HCA" className="shrink-0">
              <Button className="h-11 px-6 rounded-xl bg-white text-[#0F4C5C] hover:bg-slate-100 text-sm font-semibold">
                Start Staff Application
              </Button>
            </Link>
          </div>
        </div>
      </div>
    </MainLayout>
  );
}
