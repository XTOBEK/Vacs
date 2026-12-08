import React from "react";
import { Link } from "react-router-dom";
import { Stethoscope, Heart, UserPlus, Users, ArrowRight } from "lucide-react";
import MainLayout from "../../components/layout/MainLayout";
import { SEOHead } from "../../components/SEOHead";
import { Button } from "../../components/ui/Button";

export default function CareersPage() {
  const roles = [
    {
      title: "Personal Care Assistant (PCA)",
      role: "PCA",
      badge: "Entry Care",
      desc: "Help older adults with light chores, friendly company, errands, and reheating approved meals.",
      monthlyPay: "₦65,000 / mo",
      hourlyPay: "≈ ₦400 / hr",
      icon: UserPlus,
    },
    {
      title: "Home Care Assistant I (HCA I)",
      role: "HCA_I",
      badge: "Daily Living Care",
      desc: "Assist with bathing, safe movement, meal tray service, and everyday companionship.",
      monthlyPay: "₦75,000 / mo",
      hourlyPay: "≈ ₦468 / hr",
      icon: UserPlus,
    },
    {
      title: "Home Care Assistant II (HCA II)",
      role: "HCA_II",
      badge: "Mobility & Call In Eligible",
      desc: "Assist with bathing, safe walking, wellness checks, and Tier 5 live-in visits.",
      monthlyPay: "₦90,000 / mo",
      hourlyPay: "≈ ₦562 / hr",
      icon: UserPlus,
    },
    {
      title: "Senior Care Assistant I (SCA I)",
      role: "SCA_I",
      badge: "Senior & Live-In Care",
      desc: "Provide 12-hour shifts and 7-day rotated live-in care during sudden flare-ups.",
      monthlyPay: "₦120,000 / mo",
      hourlyPay: "≈ ₦750 / hr",
      icon: Heart,
    },
    {
      title: "Senior Care Assistant II (SCA II)",
      role: "SCA_II",
      badge: "Lead Caregiver",
      desc: "Lead 24-hour home care, mind routines, family updates, and caregiver handovers.",
      monthlyPay: "₦155,000 / mo",
      hourlyPay: "≈ ₦968 / hr",
      icon: Heart,
    },
    {
      title: "Registered Nurse Supervisor (RN)",
      role: "RN",
      badge: "Care Oversight",
      desc: "Review care assessments, guide caregivers, and check daily wellness logs.",
      monthlyPay: "₦180,000 / mo",
      hourlyPay: "≈ ₦1,125 / hr",
      icon: Stethoscope,
    },
    {
      title: "Branch Coordinator",
      role: "COORDINATOR",
      badge: "Hub Operations",
      desc: "Schedule caregiver visits and support families across Owerri, Lagos, and Abuja.",
      monthlyPay: "₦150,000 / mo",
      hourlyPay: "≈ ₦937 / hr",
      icon: Users,
    },
  ];

  return (
    <MainLayout>
      <SEOHead
        title="Caregiver Careers & Nursing Jobs in Nigeria | VACS Recruitment"
        description="Join VACS as a Caregiver, Home Care Assistant (HCA), Senior Care Assistant (SCA), or Registered Nurse Supervisor (RN). Transparent monthly salaries and hourly rates."
        schema={{
          "@type": "WebPage",
          "name": "VACS Caregiver Careers & Nursing Jobs",
          "description": "Apply for caregiving and nursing career opportunities with Visiting Angels Caregivers Solutions in Nigeria."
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
                Request Care Assessment &rarr;
              </Button>
            </Link>
          </div>

          {/* Hero */}
          <div className="text-center space-y-3 max-w-3xl mx-auto">
            <p className="text-xs font-bold uppercase tracking-wider text-[#86602B]">
              VACS Careers &amp; Hiring
            </p>
            <h1 className="text-[clamp(2rem,4vw,3.1rem)] font-extrabold tracking-tight text-[#212E61] break-words">
              Build a Caring Career with VACS
            </h1>
            <p className="text-sm sm:text-base text-[#667085] leading-relaxed">
              Explore transparent monthly salaries and hourly earnings for each role, then apply with your profile, bank details, ID records, and guarantors.
            </p>
          </div>

          {/* Role Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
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
                    <div className="flex items-baseline gap-2 mt-2">
                      <span className="text-base font-extrabold text-[#065F46] bg-[#D1FAE5] px-2.5 py-0.5 rounded-md">
                        {r.monthlyPay}
                      </span>
                      <span className="text-xs font-semibold text-[#667085]">
                        ({r.hourlyPay})
                      </span>
                    </div>
                    <p className="text-sm text-[#667085] leading-relaxed mt-2.5">{r.desc}</p>
                  </div>
                </div>

                <Link to={`/careers/apply?role=${r.role}`}>
                  <Button className="w-full rounded-xl gap-2">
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
