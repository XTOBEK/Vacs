import React from "react";
import { Link } from "react-router-dom";
import MainLayout from "../../components/layout/MainLayout";
import { SEOHead } from "../../components/SEOHead";
import { Button } from "../../components/ui/Button";
import {
  ShieldCheck,
  PhoneCall,
  CheckCircle2,
  ArrowRight,
} from "lucide-react";

export default function PlanIntroPage() {
  return (
    <MainLayout>
      <SEOHead
        title="5 Non-Medical Home Care Plans Overview | VACS Nigeria"
        description="Overview of VACS 5 non-medical home care tiers in Nigeria: Companionship, Assisted Daily Living, Extended 12-Hour Care, 24/7 Live-In, and Tier 5 Call-In Home Respite."
      />
      <div className="min-h-screen bg-[#F7F8FA] pt-28 sm:pt-32 pb-20 px-4 sm:px-6 lg:px-8 font-sans text-[#263044]">
        <div className="max-w-5xl mx-auto space-y-12">
          {/* Header */}
          <div className="text-center max-w-3xl mx-auto space-y-3">
            <p className="text-xs font-bold uppercase tracking-wider text-[#86602B]">
              VACS Care Overview &amp; Options
            </p>
            <h1 className="text-[clamp(2rem,4vw,3.1rem)] font-extrabold tracking-tight text-[#212E61] break-words">
              Warm, Non-Medical Home Care for Your Family
            </h1>
            <p className="text-base text-[#667085] leading-relaxed">
              VACS provides non-medical home care in Nigeria. RN Supervisors oversee care quality standards, caregiver coaching, and safety check-ins.
            </p>
          </div>

          {/* Tier Overview Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="bg-white rounded-2xl p-7 border border-[#E6EAF0] shadow-sm space-y-4">
              <div className="w-11 h-11 rounded-xl bg-[#EEF6F6] text-[#212E61] flex items-center justify-center font-bold">
                01
              </div>
              <div>
                <h2 className="text-xl font-bold text-[#212E61]">Tier 1: Companionship &amp; Errands</h2>
                <p className="text-xs font-semibold text-[#86602B] mt-1 tabular-nums">₦100,000 per month base rate</p>
              </div>
              <p className="text-sm text-[#667085] leading-relaxed">
                Great for active older adults who enjoy friendly visits, light chores, and errands.
              </p>
              <ul className="space-y-2 text-xs font-medium text-[#263044] pt-2 border-t border-[#E6EAF0]">
                <li className="flex items-center gap-2"><CheckCircle2 size={14} className="text-[#86602B]" /> Daily check-ins and friendly company</li>
                <li className="flex items-center gap-2"><CheckCircle2 size={14} className="text-[#86602B]" /> Helpful medication reminders</li>
                <li className="flex items-center gap-2"><CheckCircle2 size={14} className="text-[#86602B]" /> Light home tidying and errands</li>
              </ul>
            </div>

            <div className="bg-white rounded-2xl p-7 border border-[#E6EAF0] shadow-sm space-y-4">
              <div className="w-11 h-11 rounded-xl bg-[#EEF6F6] text-[#212E61] flex items-center justify-center font-bold">
                02
              </div>
              <div>
                <h2 className="text-xl font-bold text-[#212E61]">Tier 2: Assisted Daily Living</h2>
                <p className="text-xs font-semibold text-[#86602B] mt-1 tabular-nums">₦140,000 per month base rate</p>
              </div>
              <p className="text-sm text-[#667085] leading-relaxed">
                Daily help with bathing, dressing, moving safely around home, and fresh meals.
              </p>
              <ul className="space-y-2 text-xs font-medium text-[#263044] pt-2 border-t border-[#E6EAF0]">
                <li className="flex items-center gap-2"><CheckCircle2 size={14} className="text-[#86602B]" /> Bathing and personal grooming</li>
                <li className="flex items-center gap-2"><CheckCircle2 size={14} className="text-[#86602B]" /> Safe standing and walking support</li>
                <li className="flex items-center gap-2"><CheckCircle2 size={14} className="text-[#86602B]" /> Daily cooking and meal help</li>
              </ul>
            </div>

            <div className="bg-white rounded-2xl p-7 border border-[#E6EAF0] shadow-sm space-y-4">
              <div className="w-11 h-11 rounded-xl bg-[#F7F0E4] text-[#86602B] flex items-center justify-center font-bold">
                03
              </div>
              <div>
                <h2 className="text-xl font-bold text-[#212E61]">Tier 3: Extended Daily Living Support</h2>
                <p className="text-xs font-semibold text-[#86602B] mt-1 tabular-nums">₦185,000 per month base rate</p>
              </div>
              <p className="text-sm text-[#667085] leading-relaxed">
                Longer 12-hour daytime or evening hours for loved ones needing steady personal care and routine checks.
              </p>
              <ul className="space-y-2 text-xs font-medium text-[#263044] pt-2 border-t border-[#E6EAF0]">
                <li className="flex items-center gap-2"><CheckCircle2 size={14} className="text-[#86602B]" /> Extended daytime or night support hours</li>
                <li className="flex items-center gap-2"><CheckCircle2 size={14} className="text-[#86602B]" /> Daily temperature and blood pressure notes</li>
                <li className="flex items-center gap-2"><CheckCircle2 size={14} className="text-[#86602B]" /> Regular RN Quality Check-In Summary</li>
              </ul>
            </div>

            <div className="bg-white rounded-2xl p-7 border border-[#E6EAF0] shadow-sm space-y-4">
              <div className="w-11 h-11 rounded-xl bg-[#F7F0E4] text-[#86602B] flex items-center justify-center font-bold">
                04
              </div>
              <div>
                <h2 className="text-xl font-bold text-[#212E61]">Tier 4: Continuous 24/7 Live-In</h2>
                <p className="text-xs font-semibold text-[#86602B] mt-1 tabular-nums">₦240,000 per month base rate</p>
              </div>
              <p className="text-sm text-[#667085] leading-relaxed">
                Round-the-clock live-in help. Caregivers rotate every 7 days to stay fresh and alert.
              </p>
              <ul className="space-y-2 text-xs font-medium text-[#263044] pt-2 border-t border-[#E6EAF0]">
                <li className="flex items-center gap-2"><CheckCircle2 size={14} className="text-[#86602B]" /> Full day and night home support</li>
                <li className="flex items-center gap-2"><CheckCircle2 size={14} className="text-[#86602B]" /> Scheduled 7-day caregiver rotation</li>
                <li className="flex items-center gap-2"><CheckCircle2 size={14} className="text-[#86602B]" /> Morning, evening, and overnight care</li>
              </ul>
            </div>
          </div>

          {/* Tier 5 Dedicated Call-In Section */}
          <div className="bg-[#212E61] text-white rounded-2xl p-7 sm:p-10 shadow-sm space-y-6">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-xl bg-white/10 text-[#CEA663] flex items-center justify-center shrink-0">
                <PhoneCall size={22} />
              </div>
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-[#CEA663]">Call-In Home Respite</p>
                <h2 className="text-xl sm:text-2xl font-bold text-white">Tier 5: Standby Retainer &amp; Rapid Live-In Support</h2>
              </div>
            </div>
            <p className="text-sm text-[#E6EAF0]/90 max-w-3xl leading-relaxed">
              Live independently with a ₦25,000 monthly standby retainer. Call anytime for non-medical respite or daily living backup with a 2 to 4 hour caregiver arrival.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-4 border-t border-white/15">
              <div className="p-4 rounded-xl bg-white/5 border border-white/10">
                <p className="text-xs text-[#A3C7CF] font-semibold">Standby Retainer</p>
                <p className="text-xl font-bold text-[#CEA663] mt-1 tabular-nums">₦25,000 / mo</p>
                <p className="text-xs text-[#E6EAF0]/80 mt-1">Keeps your care file ready</p>
              </div>
              <div className="p-4 rounded-xl bg-white/5 border border-white/10">
                <p className="text-xs text-[#A3C7CF] font-semibold">Active 24-Hr Rate</p>
                <p className="text-xl font-bold text-white mt-1 tabular-nums">₦10,500 / day</p>
                <p className="text-xs text-[#E6EAF0]/80 mt-1">3-day minimum call-out (₦31,500)</p>
              </div>
              <div className="p-4 rounded-xl bg-white/5 border border-white/10">
                <p className="text-xs text-[#A3C7CF] font-semibold">Weekly Block Rate</p>
                <p className="text-xl font-bold text-[#A3C7CF] mt-1 tabular-nums">₦70,000 / week</p>
                <p className="text-xs text-[#E6EAF0]/80 mt-1">14-day block available (₦140,000)</p>
              </div>
            </div>
          </div>

          {/* CTA Box */}
          <div className="text-center bg-white border border-[#E6EAF0] rounded-2xl p-8 sm:p-12 space-y-5 shadow-sm">
            <div className="w-12 h-12 rounded-xl bg-[#EEF6F6] text-[#212E61] flex items-center justify-center mx-auto">
              <ShieldCheck size={24} />
            </div>
            <h2 className="text-2xl sm:text-3xl font-bold text-[#212E61]">Ready to Arrange Safe Home Care?</h2>
            <p className="text-sm sm:text-base text-[#667085] max-w-xl mx-auto">
              Start a quick care check below. A Registered Nurse reviews your form and recommends the safest care plan.
            </p>
            <div className="flex flex-wrap justify-center gap-3 pt-2">
              <Link to="/enroll">
                <Button size="lg" className="rounded-xl gap-2">
                  Start Care Assessment <ArrowRight size={16} />
                </Button>
              </Link>
              <Link to="/plans">
                <Button variant="outline" size="lg" className="rounded-xl">
                  Compare Care Plans
                </Button>
              </Link>
            </div>
          </div>
        </div>
      </div>
    </MainLayout>
  );
}
