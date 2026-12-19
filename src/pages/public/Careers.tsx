import React from "react";
import { Link } from "react-router-dom";
import { Stethoscope, Heart, UserPlus, Users, ArrowRight } from "lucide-react";
import MainLayout from "../../components/layout/MainLayout";
import { SEOHead } from "../../components/SEOHead";
import { Button } from "../../components/ui/Button";
import careersCaregiverTeamImg from "../../assets/images/careers_caregiver_team_1797170691737.jpg";

export default function CareersPage() {
  const roles = [
    {
      title: "Personal Care Assistant (PCA)",
      role: "PCA",
      badge: "Foundation Rank · Tier 1",
      desc: "Help older adults with companionship, light housekeeping, errands, approved meal reheating, and daily check-ins.",
      monthlyPay: "₦65,000 - ₦75,000 / mo",
      hourlyPay: "≈ ₦400 - ₦468 / hr",
      icon: UserPlus,
    },
    {
      title: "Home Care Assistant (HCA)",
      role: "HCA",
      badge: "Intermediate · Call-In Eligible",
      desc: "Assist with bathing, grooming, safe mobility transfers, wellness logs, and Tier 5 live-in respite visits.",
      monthlyPay: "₦90,000 / mo",
      hourlyPay: "≈ ₦562 / hr",
      icon: UserPlus,
    },
    {
      title: "Senior Care Assistant I (SCA I)",
      role: "SCA_I",
      badge: "Advanced · Live-In Care",
      desc: "Provide 12-hour shifts, memory-routine companionship, and 7-day rotated 24-hour live-in home care.",
      monthlyPay: "₦120,000 / mo",
      hourlyPay: "≈ ₦750 / hr",
      icon: Heart,
    },
    {
      title: "Senior Care Assistant II (SCA II)",
      role: "SCA_II",
      badge: "Mastery · Lead Caregiver",
      desc: "Lead continuous 24-hour non-medical home care, daily routines, peer coaching, family updates, and handovers.",
      monthlyPay: "₦155,000 / mo",
      hourlyPay: "≈ ₦968 / hr",
      icon: Heart,
    },
    {
      title: "Registered Nurse Supervisor (RN)",
      role: "RN",
      badge: "Care Quality & Coaching",
      desc: "Oversee non-medical care standards, mentor caregivers through VACS Academy, and review safety escalations.",
      monthlyPay: "₦180,000 / mo",
      hourlyPay: "≈ ₦1,125 / hr",
      icon: Stethoscope,
    },
    {
      title: "Branch Coordinator",
      role: "COORDINATOR",
      badge: "Hub Operations",
      desc: "Schedule caregiver visits, manage shift logistics, and support families across Owerri, Lagos, and Abuja.",
      monthlyPay: "₦150,000 / mo",
      hourlyPay: "≈ ₦937 / hr",
      icon: Users,
    },
    {
      title: "Academy Head Master (HM)",
      role: "HM",
      badge: "VACS Training School Lead",
      desc: "Oversee VACS Training Academy classes, student pacing, shift attendance, exam windows, and course grading.",
      monthlyPay: "₦175,000 / mo",
      hourlyPay: "≈ ₦1,093 / hr",
      icon: Stethoscope,
    },
  ];

  return (
    <MainLayout>
      <SEOHead
        title="Caregiver Careers & Nursing Quality Jobs in Nigeria | VACS Recruitment"
        description="Join VACS across 4 non-medical Caregiver Ranks (PCA, HCA, SCA I, SCA II), RN Supervisor (quality & coaching), or Branch Coordinator. Transparent monthly Naira pay."
        schema={{
          "@type": "WebPage",
          "name": "VACS Caregiver Careers & Team Roles",
          "description": "Apply for non-medical caregiving, RN quality oversight, and care coordination roles with Visiting Angels Caregivers Solutions in Nigeria."
        }}
      />
      <div className="min-h-screen bg-[#F7F8FA] pt-28 sm:pt-32 pb-20 px-4 sm:px-6 lg:px-8 font-sans text-[#263044]">
        <div className="max-w-6xl mx-auto space-y-10">
          {/* Switch notice for families seeking care */}
          <div className="bg-white border border-[#E6EAF0] rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <p className="text-xs sm:text-sm text-[#667085] font-medium">
              <span className="font-bold text-[#212E61]">Job Applications:</span> Apply here to work with VACS. Need care for a family member?
            </p>
            <Link to="/enroll" className="shrink-0">
              <Button variant="outline" size="sm" className="rounded-xl">
                Client Signup &rarr;
              </Button>
            </Link>
          </div>

          <div className="text-center space-y-3 max-w-3xl mx-auto">
            <p className="text-xs font-bold uppercase tracking-wider text-[#86602B]">
              VACS Careers &amp; 4 Caregiver Ranks
            </p>
            <h1 className="text-[clamp(1.85rem,4vw,3.1rem)] font-extrabold tracking-tight text-[#212E61] break-words text-balance">
              Build a Steady Care Career in Owerri &amp; Across Nigeria
            </h1>
            <p className="text-[15px] sm:text-base text-[#667085] leading-relaxed">
              Good care takes patience, steady hands, and honesty. VACS gives you clear shift rules, fair pay tied to your rank and schedule, and practical training so you never feel thrown into a home blind.
            </p>
          </div>

          <div className="bg-white border border-[#E6EAF0] rounded-2xl overflow-hidden shadow-xs grid grid-cols-1 lg:grid-cols-12 items-center">
            <div className="lg:col-span-6 aspect-[4/3] w-full overflow-hidden">
              <img
                src={careersCaregiverTeamImg}
                alt="Smiling uniformed VACS caregivers inside the caregiver training center"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="lg:col-span-6 p-6 sm:p-8 space-y-3">
              <p className="text-xs font-bold uppercase tracking-wider text-[#0F4C5C]">
                Respect, Training &amp; Clear Growth
              </p>
              <h2 className="text-xl sm:text-2xl font-bold text-[#212E61]">
                Grow From Starter Caregiver to Senior Care Leader
              </h2>
              <p className="text-sm text-[#667085] leading-relaxed">
                Start as a Personal Care Assistant (PCA) and advance through the VACS Training Academy to HCA, SCA I, and SCA II with verified certificates and clear monthly pay tiers.
              </p>
              <div className="pt-1 flex flex-wrap gap-2.5">
                <Link to="/dashboard/academy">
                  <Button variant="outline" size="sm" className="rounded-xl">
                    Explore Training Academy
                  </Button>
                </Link>
              </div>
            </div>
          </div>

          {/* Role Cards (1 col mobile, 2 cols tablet, 3 cols laptop) */}
          <div className="grid grid-cols-1 md:grid-cols-2 min-[1025px]:grid-cols-3 gap-6">
            {roles.map((r) => (
              <div
                key={r.role}
                className="bg-white border border-[#E6EAF0] p-6 sm:p-7 rounded-2xl hover:border-[#212E61]/40 hover:shadow-md transition-colors duration-150 flex flex-col justify-between gap-6 min-w-0"
              >
                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-3">
                    <div className="w-11 h-11 bg-[#EEF6F6] text-[#212E61] rounded-xl flex items-center justify-center shrink-0">
                      <r.icon size={22} />
                    </div>
                    <span className="text-xs font-semibold text-[#86602B]">
                      {r.badge}
                    </span>
                  </div>
                  <div>
                    <h2 className="text-lg font-bold text-[#212E61]">{r.title}</h2>
                    <div className="flex flex-wrap items-baseline gap-2 mt-2 tabular-nums">
                      <span className="text-base font-extrabold text-[#065F46]">
                        {r.monthlyPay}
                      </span>
                      <span className="text-xs font-semibold text-[#667085]">
                        ({r.hourlyPay})
                      </span>
                    </div>
                    <p className="text-[15px] sm:text-sm text-[#667085] leading-relaxed mt-2.5">{r.desc}</p>
                  </div>
                </div>

                <Link to={`/careers/apply?role=${r.role}`}>
                  <Button className="w-full min-h-[44px] rounded-xl gap-2">
                    Apply for {r.role.replace("_", " ")} <ArrowRight size={16} />
                  </Button>
                </Link>
              </div>
            ))}
          </div>

          {/* Integrity Callout */}
          <div className="p-6 sm:p-10 bg-[#212E61] rounded-2xl text-white flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="space-y-2 max-w-2xl">
              <h3 className="text-xl sm:text-2xl font-bold tracking-tight">
                Fair Review &amp; Safe Onboarding
              </h3>
              <p className="text-sm text-[#E6EAF0]/90 leading-relaxed">
                Our team reviews every new application carefully. We verify your background, ID, and guarantors before your first shift.
              </p>
            </div>
            <Link to="/careers/apply?role=PCA" className="shrink-0">
              <Button variant="gold" size="lg" className="rounded-xl">
                Start Staff Application
              </Button>
            </Link>
          </div>
        </div>
      </div>
    </MainLayout>
  );
}
