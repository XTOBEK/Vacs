import React, { useState, useEffect } from "react";
import { motion, AnimatePresence } from "motion/react";
import { Button } from "../../components/ui/Button";
import {
  Home,
  Heart,
  ShieldCheck,
  UserPlus,
  Stethoscope,
  Users,
  ChevronRight,
  ArrowRight,
  Clock,
  CheckCircle2,
  X,
} from "lucide-react";
import { Link } from "react-router-dom";
import MainLayout from "../../components/layout/MainLayout";
import { SEOHead } from "../../components/SEOHead";
import { db } from "../../lib/firebase";
import { doc, onSnapshot } from "firebase/firestore";
import vacsNurseHeroImg from "../../assets/images/vacs_nurse_hero_1796387873384.jpg";
import { sanitizeCmsLanding } from "../../lib/cmsDefaults";

export default function LandingPage() {
  const [isDiscoveryOpen, setIsDiscoveryOpen] = useState(false);
  const [cmsData, setCmsData] = useState<any>(null);

  useEffect(() => {
    const unsub = onSnapshot(doc(db, "cms", "landing"), (snap) => {
      if (snap.exists()) setCmsData(snap.data());
    });
    return unsub;
  }, []);

  const cleanLanding = sanitizeCmsLanding(cmsData);
  const heroDescription = cleanLanding.heroDescription;
  const heroImgSrc = cleanLanding.heroImage || vacsNurseHeroImg;

  return (
    <MainLayout>
      <SEOHead
        title="VACS | Visiting Angels Caregivers Solutions Nigeria – Non-Medical Home Care"
        description="Safe, dignified, and accountable non-medical home care in Nigeria. Companionship, daily living support, meal prep, and errands with Registered Nurse quality-of-care oversight."
        schema={{
          "@type": "LocalBusiness",
          "name": "Visiting Angels Caregivers Solutions (VACS)",
          "alternateName": "VACS Nigeria",
          "url": "https://visitingangels.com.ng",
          "logo": "https://visitingangels.com.ng/assets/vacs-icon-192.png",
          "description": "Safe, dignified, and accountable non-medical home care in Nigeria with Registered Nurse quality-of-care oversight.",
          "address": {
            "@type": "PostalAddress",
            "addressLocality": "Owerri",
            "addressRegion": "Imo State",
            "addressCountry": "NG"
          },
          "telephone": "+2348062146613"
        }}
      />
      {/* Hero Section: Balanced 7/5 Grid Above the Fold + Clean Mobile Card */}
      <section className="pt-[64px] sm:pt-[80px] lg:pt-[116px] bg-[#F5F7FA] border-b border-[#E6EAF0] overflow-hidden relative">
        {/* Desktop Full-Bleed Background Image + Smooth Left Light Fade */}
        <div
          className="hidden lg:block absolute inset-0 top-[116px] pointer-events-none z-0"
          aria-hidden="true"
        >
          <img
            src={heroImgSrc}
            alt=""
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover object-[78%_18%]"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#F5F7FA] via-[#F5F7FA]/95 via-[48%] to-transparent" />
          <div className="absolute inset-0 bg-gradient-to-t from-[#F5F7FA]/25 via-transparent to-transparent" />
        </div>

        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-9 lg:py-14 relative z-10">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
            <div className="lg:col-span-7 space-y-4 sm:space-y-5 min-w-0">
              <h1 className="text-[clamp(2rem,4.2vw,3.35rem)] font-extrabold text-[#212E61] leading-[1.08] tracking-tight break-words">
                {cleanLanding.heroTitle ? (
                  cleanLanding.heroTitle
                ) : (
                  <>
                    Compassionate Care.
                    <br />
                    <span className="text-[#86602B]">A Better Tomorrow.</span>
                  </>
                )}
              </h1>

              <p className="text-base sm:text-lg text-[#263044] max-w-xl leading-relaxed font-medium">
                {heroDescription}
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <Link to="/services">
                  <Button size="lg" className="rounded-xl px-6 gap-2 shadow-sm">
                    <span>Explore Our Services</span>
                    <ArrowRight size={17} />
                  </Button>
                </Link>
                <Link
                  to="/contact"
                  className="inline-flex items-center justify-center min-h-[48px] px-7 rounded-xl border border-[#CEA663] bg-white text-[#212E61] text-sm font-semibold hover:bg-[#F7F0E4] transition-colors shadow-xs"
                >
                  Contact Us
                </Link>
              </div>

              <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-1 pb-2 text-sm font-semibold">
                <Link
                  to="/enroll"
                  className="text-[#212E61] hover:text-[#86602B] inline-flex items-center gap-1 transition-colors py-1"
                >
                  <span>Start Care Assessment</span>
                  <ChevronRight size={15} />
                </Link>
                <button
                  type="button"
                  onClick={() => setIsDiscoveryOpen(true)}
                  className="text-[#475569] hover:text-[#212E61] inline-flex items-center gap-1 cursor-pointer transition-colors py-1"
                >
                  <span>Quick Portals</span>
                  <ChevronRight size={15} />
                </button>
              </div>
            </div>

            {/* Right Column: Clean Visual Balance on Desktop + Crisp Framed Photo on Mobile/Tablet */}
            <div className="lg:col-span-5">
              <div className="lg:hidden aspect-[16/10] rounded-2xl overflow-hidden border border-[#E6EAF0] shadow-md bg-white mb-2">
                <img
                  src={heroImgSrc}
                  alt="Visiting Angels Caregivers Solutions caregiver in navy uniform caring for an older adult at home"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover object-[72%_18%]"
                />
              </div>
              <div className="hidden lg:block min-h-[340px]" aria-hidden="true" />
            </div>
          </div>
        </div>
      </section>

      {/* 4-Column Navy Brand Promise Strip */}
      <section className="bg-[#212E61] text-white border-b border-[#18234C]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 lg:gap-0 lg:divide-x lg:divide-white/15">
          <div className="flex items-center lg:justify-center gap-3.5 px-2 lg:px-5">
            <div className="w-10 h-10 rounded-xl bg-white/10 text-[#CEA663] flex items-center justify-center shrink-0">
              <Home size={20} />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-bold text-white leading-tight">Personalized</p>
              <p className="text-sm font-bold text-white leading-tight">Care Plans</p>
            </div>
          </div>

          <div className="flex items-center lg:justify-center gap-3.5 px-2 lg:px-5">
            <div className="w-10 h-10 rounded-xl bg-white/10 text-[#CEA663] flex items-center justify-center shrink-0">
              <ShieldCheck size={20} />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-bold text-white leading-tight">Trusted &amp;</p>
              <p className="text-sm font-bold text-white leading-tight">Professional</p>
            </div>
          </div>

          <div className="flex items-center lg:justify-center gap-3.5 px-2 lg:px-5">
            <div className="w-10 h-10 rounded-xl bg-white/10 text-[#CEA663] flex items-center justify-center shrink-0">
              <Users size={20} />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-bold text-white leading-tight">Compassionate</p>
              <p className="text-sm font-bold text-white leading-tight">Caregivers</p>
            </div>
          </div>

          <div className="flex items-center lg:justify-center gap-3.5 px-2 lg:px-5">
            <div className="w-10 h-10 rounded-xl bg-white/10 text-[#CEA663] flex items-center justify-center shrink-0">
              <Clock size={20} />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-bold text-white leading-tight">Flexible Care</p>
              <p className="text-sm font-bold text-white leading-tight">Options</p>
            </div>
          </div>
        </div>
      </section>

      {/* Care Overview Section */}
      <section className="py-16 sm:py-20 px-4 sm:px-6 lg:px-8 bg-[#F7F8FA]">
        <div className="max-w-7xl mx-auto space-y-10">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div className="max-w-2xl space-y-2">
              <p className="text-xs font-bold uppercase tracking-wider text-[#86602B]">
                How VACS Supports Your Family
              </p>
              <h2 className="text-2xl sm:text-3xl font-bold text-[#212E61] tracking-tight">
                Safe Daily Living Support at Home
              </h2>
              <p className="text-sm sm:text-base text-[#667085]">
                Caregivers help with meals, bathing, moving around, and errands. Registered Nurses review every update.
              </p>
            </div>
            <Link to="/plans" className="shrink-0">
              <Button variant="outline" className="rounded-xl">
                View Care Plans
              </Button>
            </Link>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="bg-white border border-[#E6EAF0] rounded-2xl p-6 space-y-3 shadow-xs">
              <div className="w-11 h-11 rounded-xl bg-[#EEF6F6] text-[#212E61] flex items-center justify-center font-bold">
                01
              </div>
              <h3 className="text-lg font-bold text-[#212E61]">Guided Care Assessment</h3>
              <p className="text-sm text-[#667085] leading-relaxed">
                Tell us about your loved one and home setup. A Registered Nurse recommends the safest plan.
              </p>
            </div>
            <div className="bg-white border border-[#E6EAF0] rounded-2xl p-6 space-y-3 shadow-xs">
              <div className="w-11 h-11 rounded-xl bg-[#F7F0E4] text-[#86602B] flex items-center justify-center font-bold">
                02
              </div>
              <h3 className="text-lg font-bold text-[#212E61]">Verified Caregiver Match</h3>
              <p className="text-sm text-[#667085] leading-relaxed">
                Checked and trained caregivers arrive on time with clear daily checklists.
              </p>
            </div>
            <div className="bg-white border border-[#E6EAF0] rounded-2xl p-6 space-y-3 shadow-xs">
              <div className="w-11 h-11 rounded-xl bg-[#EEF6F6] text-[#212E61] flex items-center justify-center font-bold">
                03
              </div>
              <h3 className="text-lg font-bold text-[#212E61]">Live Family Peace of Mind</h3>
              <p className="text-sm text-[#667085] leading-relaxed">
                Check daily meals, visit times, and nurse summaries anytime in the Client Portal.
              </p>
            </div>
          </div>

          {/* Highlighted Callout Card */}
          <div className="bg-white border border-[#E6EAF0] rounded-2xl p-6 sm:p-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6 shadow-xs">
            <div className="space-y-2 max-w-2xl">
              <p className="text-xs font-bold uppercase tracking-wider text-[#86602B]">
                On-Call Standby for Solo Adults
              </p>
              <h3 className="text-xl sm:text-2xl font-bold text-[#212E61]">
                Need Fast 24-Hour Live-In Help?
              </h3>
              <p className="text-sm text-[#667085] leading-relaxed">
                Our Tier 5 standby plan keeps your file ready. Call anytime for a 2 to 4 hour caregiver dispatch.
              </p>
            </div>
            <div className="flex flex-wrap gap-3 shrink-0">
              <Link to="/plan">
                <Button variant="outline" className="rounded-xl">
                  Read Care Overview
                </Button>
              </Link>
              <Link to="/enroll">
                <Button className="rounded-xl gap-2">
                  <CheckCircle2 size={16} />
                  Start Care Assessment
                </Button>
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Discovery Modal */}
      <AnimatePresence>
        {isDiscoveryOpen && (
          <div className="fixed inset-0 z-[200] flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsDiscoveryOpen(false)}
              className="absolute inset-0 bg-[#212E61]/60 backdrop-blur-xs"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 16 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 16 }}
              className="relative w-full max-w-lg bg-white rounded-2xl shadow-2xl overflow-hidden p-6 sm:p-8 border border-[#E6EAF0]"
            >
              <button
                type="button"
                onClick={() => setIsDiscoveryOpen(false)}
                aria-label="Close quick portals dialog"
                className="absolute top-4 right-4 min-h-[44px] min-w-[44px] inline-flex items-center justify-center text-[#667085] hover:text-[#212E61] hover:bg-[#F7F8FA] rounded-xl transition-colors cursor-pointer"
              >
                <X size={20} />
              </button>

              <div className="text-center mb-6">
                <div className="w-12 h-12 bg-[#EEF6F6] text-[#212E61] rounded-xl flex items-center justify-center mx-auto mb-3">
                  <Users size={24} />
                </div>
                <h2 className="text-2xl font-bold text-[#212E61]">Choose Your Path</h2>
                <p className="text-sm text-[#667085] mt-1">
                  Quick links for families, nurses, and caregivers
                </p>
              </div>

              <div className="space-y-3">
                <DiscoveryOption
                  icon={<Heart className="text-[#86602B]" />}
                  title="Request Client Care Assessment"
                  description="Start a guided home care assessment reviewed by an RN Supervisor."
                  path="/enroll"
                  onSelect={() => setIsDiscoveryOpen(false)}
                />
                <DiscoveryOption
                  icon={<Stethoscope className="text-[#212E61]" />}
                  title="Apply as RN Supervisor"
                  description="Join our nursing supervision team across Nigeria."
                  path="/careers/apply?role=RN"
                  onSelect={() => setIsDiscoveryOpen(false)}
                />
                <DiscoveryOption
                  icon={<UserPlus className="text-[#212E61]" />}
                  title="Apply as HCA / SCA Caregiver"
                  description="Submit your caregiver application and verification credentials."
                  path="/careers/apply?role=HCA"
                  onSelect={() => setIsDiscoveryOpen(false)}
                />
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </MainLayout>
  );
}

function DiscoveryOption({ icon, title, description, path, onSelect }: any) {
  return (
    <Link
      to={path}
      onClick={onSelect}
      className="flex items-start gap-4 p-4 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] hover:bg-[#EEF6F6] hover:border-[#212E61]/30 transition-colors group"
    >
      <div className="w-11 h-11 bg-white rounded-xl border border-[#E6EAF0] flex items-center justify-center shrink-0">
        {React.cloneElement(icon, { size: 20 })}
      </div>
      <div className="flex-1 min-w-0">
        <h3 className="font-bold text-[#212E61] text-sm flex items-center justify-between">
          <span>{title}</span>
          <ChevronRight size={16} className="text-[#667085] group-hover:translate-x-1 transition-transform duration-150" />
        </h3>
        <p className="text-xs text-[#667085] mt-1 leading-snug">{description}</p>
      </div>
    </Link>
  );
}
