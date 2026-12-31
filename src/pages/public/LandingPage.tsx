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
import vacsAcademyImg from "../../assets/images/vacs_academy_training_1796231198360.jpg";
import appMobileShowcaseImg from "../../assets/images/app_mobile_showcase_1797170691840.jpg";
import { sanitizeCmsLanding } from "../../lib/cmsDefaults";

export default function LandingPage() {
  const [isDiscoveryOpen, setIsDiscoveryOpen] = useState(false);
  const [cmsData, setCmsData] = useState<any>(null);
  const [heroImgError, setHeroImgError] = useState(false);

  useEffect(() => {
    const unsub = onSnapshot(doc(db, "cms", "landing"), (snap) => {
      if (snap.exists()) {
        setCmsData(snap.data());
        setHeroImgError(false);
      }
    });
    return unsub;
  }, []);

  const cleanLanding = sanitizeCmsLanding(cmsData);
  const heroDescription = cleanLanding.heroDescription;
  const heroImgSrc =
    !heroImgError && cleanLanding.heroImage
      ? cleanLanding.heroImage
      : vacsNurseHeroImg;

  return (
    <MainLayout>
      <SEOHead
        title="Home Caregiver & Caregiver Service Nigeria | VACS"
        description="Trusted home caregiver and live-in home caregiver service in New Owerri, Lagos, and Abuja. Structured, supervised non-medical daily living support."
        keywords="home caregiver, live-in home caregiver, caregiver service, caregiver jobs, caregiver jobs near me, non-medical home care Nigeria, New Owerri home care, VACS Nigeria"
        canonicalPath="/"
        schema={[
          {
            "@type": "LocalBusiness",
            name: "Visiting Angels Caregivers Solutions (VACS)",
            alternateName: "VACS Nigeria",
            url: "https://visitingangels.com.ng",
            logo: "https://visitingangels.com.ng/pwa-512x512.png",
            description:
              "Trusted home caregiver and live-in home caregiver service in Nigeria offering structured, supervised non-medical daily living support.",
            address: {
              "@type": "PostalAddress",
              streetAddress: "Unit #1, FXHH+8X5, Ogbosisi Road / Umuguma Road corridor",
              addressLocality: "New Owerri",
              addressRegion: "Imo State",
              postalCode: "460281",
              addressCountry: "NG",
            },
            areaServed: ["New Owerri", "Owerri", "Umuguma", "Lagos", "Abuja", "Port Harcourt", "Enugu", "Nigeria"],
            telephone: "+2348062146613",
          },
          {
            "@type": "Service",
            name: "Home Caregiver & Live-In Home Caregiver Service",
            serviceType: [
              "Home Caregiver Service",
              "Live-In Home Caregiver",
              "Senior Companion Care",
              "Assisted Daily Living Support",
            ],
            provider: {
              "@type": "LocalBusiness",
              name: "Visiting Angels Caregivers Solutions (VACS)",
            },
            areaServed: "Nigeria",
          },
        ]}
      />
      {/* Hero Section: Full-bleed photo with text hovering cleanly over the quiet left side */}
      <section className="pt-[64px] sm:pt-[80px] lg:pt-[116px] bg-[#F5F7FA] border-b border-[#E6EAF0] overflow-x-clip">
        <div className="relative w-full md:min-h-[500px] lg:min-h-[560px] xl:min-h-[600px] flex items-center">
          {/* Full-bleed hero background starting directly below the header */}
          <img
            src={heroImgSrc}
            alt="Visiting Angels Caregivers Solutions caregiver in navy uniform smiling with an older Nigerian adult at home"
            referrerPolicy="no-referrer"
            onError={() => {
              if (!heroImgError) setHeroImgError(true);
            }}
            className="hidden md:block absolute inset-0 w-full h-full object-cover object-[100%_8%]"
          />
          {/* Left-side fade keeps hovering text crisp while leaving the caregiver and older adult vivid */}
          <div
            aria-hidden="true"
            className="hidden md:block absolute inset-0 bg-gradient-to-r from-[#F5F7FA]/96 from-0% via-[#F5F7FA]/86 via-34% to-transparent to-58%"
          />
          {/* Subtle top/bottom vignette on medium tablets for comfortable text contrast */}
          <div
            aria-hidden="true"
            className="hidden md:block lg:hidden absolute inset-0 bg-gradient-to-r from-[#F5F7FA]/95 via-[#F5F7FA]/75 to-transparent"
          />

          <div className="relative z-10 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 md:py-14 lg:py-16">
            <div className="max-w-[560px] lg:max-w-[580px] space-y-4 sm:space-y-5 min-w-0">
              <p className="text-xs font-bold uppercase tracking-wider text-[#86602B]">
                Nigeria · Non-Medical Home Care
              </p>
              <h1 className="text-[clamp(1.9rem,3.8vw,3.15rem)] font-extrabold text-[#212E61] leading-[1.12] tracking-tight break-words text-balance drop-shadow-[0_1px_0_rgba(255,255,255,0.65)]">
                {cleanLanding.heroTitle ? (
                  cleanLanding.heroTitle
                ) : (
                  <>
                    Dependable Home Care in Nigeria,{" "}
                    <span className="text-[#86602B]">
                      Without Leaving Familiar Surroundings
                    </span>
                  </>
                )}
              </h1>

              <p className="text-[15px] sm:text-[17px] text-[#263044] max-w-xl leading-relaxed font-medium">
                {heroDescription}
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <Link to="/enroll" className="w-full sm:w-auto">
                  <Button
                    size="lg"
                    className="w-full sm:w-auto min-h-[46px] rounded-xl px-6 gap-2 shadow-sm whitespace-nowrap"
                  >
                    <span>Client Signup</span>
                    <ArrowRight size={17} />
                  </Button>
                </Link>
                <Link
                  to="/careers"
                  className="w-full sm:w-auto inline-flex items-center justify-center min-h-[46px] px-7 rounded-xl border border-[#CEA663] bg-white/95 text-[#212E61] text-sm font-semibold hover:bg-[#F7F0E4] transition-colors shadow-xs whitespace-nowrap"
                >
                  Join Our Care Team
                </Link>
              </div>

              <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-1 text-sm font-semibold">
                <Link
                  to="/plans"
                  className="text-[#212E61] hover:text-[#86602B] inline-flex items-center gap-1 transition-colors py-2 min-h-[44px]"
                >
                  <span>Compare Care Plans</span>
                  <ChevronRight size={15} />
                </Link>
                <button
                  type="button"
                  onClick={() => setIsDiscoveryOpen(true)}
                  className="text-[#334155] hover:text-[#212E61] inline-flex items-center gap-1 cursor-pointer transition-colors py-2 min-h-[44px]"
                >
                  <span>Quick Portals</span>
                  <ChevronRight size={15} />
                </button>
              </div>
            </div>

            {/* Mobile-only clean framed photo beneath the text so faces never hide behind copy on narrow screens */}
            <div className="md:hidden mt-6 relative aspect-[16/10] w-full rounded-2xl overflow-hidden border border-[#E6EAF0] shadow-sm bg-[#EAE6DF]">
              <img
                src={heroImgSrc}
                alt="Visiting Angels Caregivers Solutions caregiver in navy uniform smiling with an older Nigerian adult at home"
                referrerPolicy="no-referrer"
                onError={() => {
                  if (!heroImgError) setHeroImgError(true);
                }}
                className="w-full h-full object-cover object-[100%_8%]"
              />
            </div>
          </div>
        </div>
      </section>

      {/* 4-Column Navy Brand Promise Table Strip */}
      <section className="bg-[#212E61] text-white border-b border-[#18234C]">
        <div className="max-w-7xl mx-auto px-0 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 border-t sm:border-x border-white/15">
            {[
              {
                Icon: Home,
                title: "Daily Routines",
                desc: "Meals, bathing & home upkeep",
              },
              {
                Icon: ShieldCheck,
                title: "Checked & Vetted",
                desc: "Verified IDs & 2 guarantors",
              },
              {
                Icon: Users,
                title: "RN Quality Review",
                desc: "Clear non-medical boundaries",
              },
              {
                Icon: Clock,
                title: "6h to 24h Coverage",
                desc: "Steady Day-7 live-in rotation",
              },
            ].map(({ Icon, title, desc }, idx) => (
              <div
                key={title}
                className={[
                  "flex items-center gap-3.5 px-5 py-5 bg-[#212E61] hover:bg-white/[0.04] transition-colors h-full",
                  idx > 0 ? "border-t border-white/15" : "",
                  idx === 1 ? "sm:border-t-0 sm:border-l" : "",
                  idx === 2 ? "lg:border-t-0 lg:border-l" : "",
                  idx === 3 ? "sm:border-l lg:border-t-0" : "",
                ].join(" ")}
              >
                <div className="w-10 h-10 rounded-xl bg-white/10 border border-white/10 text-[#CEA663] flex items-center justify-center shrink-0">
                  <Icon size={20} />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-bold text-white leading-snug">{title}</p>
                  <p className="text-xs text-[#E6EAF0]/80 leading-snug mt-0.5">{desc}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Why Families Choose VACS */}
      <section className="py-12 sm:py-16 lg:py-20 px-4 sm:px-6 lg:px-8 bg-[#F7F8FA]">
        <div className="max-w-7xl mx-auto space-y-10">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div className="max-w-2xl space-y-2">
              <p className="text-xs font-bold uppercase tracking-wider text-[#86602B]">
                Why Families Choose VACS
              </p>
              <h2 className="text-2xl sm:text-3xl font-bold text-[#212E61] tracking-tight text-balance">
                Honest Daily Support Around Familiar Home Life
              </h2>
              <p className="text-[15px] sm:text-base text-[#667085] leading-relaxed">
                VACS provides daily home support, companionship, mobility help, and wellness checks. We do not offer hospital care or medical prescriptions.
              </p>
            </div>
            <Link to="/plans" className="shrink-0">
              <Button variant="outline" className="min-h-[44px] rounded-xl">
                View Care Plans
              </Button>
            </Link>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 min-[1025px]:grid-cols-3 gap-6">
            <div className="bg-white border border-[#E6EAF0] rounded-2xl p-6 space-y-3 shadow-xs">
              <div className="w-11 h-11 rounded-xl bg-[#EEF6F6] text-[#212E61] flex items-center justify-center font-bold tabular-nums">
                01
              </div>
              <h3 className="text-lg font-bold text-[#212E61]">Real Accountability</h3>
              <p className="text-[15px] sm:text-sm text-[#667085] leading-relaxed">
                Every visit follows clear routines, scheduled check-ins, and live camera verification so families aren&apos;t left guessing.
              </p>
            </div>
            <div className="bg-white border border-[#E6EAF0] rounded-2xl p-6 space-y-3 shadow-xs">
              <div className="w-11 h-11 rounded-xl bg-[#F7F0E4] text-[#86602B] flex items-center justify-center font-bold tabular-nums">
                02
              </div>
              <h3 className="text-lg font-bold text-[#212E61]">Trained, Vetted People</h3>
              <p className="text-[15px] sm:text-sm text-[#667085] leading-relaxed">
                Caregivers go through structured training, identity and guarantor checks, and clear rank expectations before taking solo assignments.
              </p>
            </div>
            <div className="bg-white border border-[#E6EAF0] rounded-2xl p-6 space-y-3 shadow-xs md:col-span-2 min-[1025px]:col-span-1">
              <div className="w-11 h-11 rounded-xl bg-[#EEF6F6] text-[#212E61] flex items-center justify-center font-bold tabular-nums">
                03
              </div>
              <h3 className="text-lg font-bold text-[#212E61]">Built Around Real Schedules</h3>
              <p className="text-[15px] sm:text-sm text-[#667085] leading-relaxed">
                Whether a family needs ~6 hours a day, ~8 hours with guided movement, ~12 hours with outside errands/work support, or 24-hour live-in care with rotation, the plan matches actual daily life.
              </p>
            </div>
          </div>

          {/* For Families & For Caregivers (1 col mobile, 2 cols tablet & laptop) */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="bg-white border border-[#E6EAF0] rounded-2xl overflow-hidden shadow-xs flex flex-col justify-between">
              <div className="aspect-[16/9] w-full overflow-hidden">
                <img
                  src={appMobileShowcaseImg}
                  alt="Nigerian family guardian checking VACS Home Care updates on smartphone"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="p-6 sm:p-8 space-y-2 flex-1 flex flex-col justify-between">
                <div className="space-y-2">
                  <p className="text-xs font-bold uppercase tracking-wider text-[#0F4C5C]">
                    For Families &amp; App Alerts
                  </p>
                  <h3 className="text-xl font-bold text-[#212E61]">
                    Clear Pricing, Live Alerts &amp; Mobile App
                  </h3>
                  <p className="text-[15px] sm:text-sm text-[#667085] leading-relaxed">
                    Follow shift check-ins, daily notes, and nurse reviews from your phone. Get clear pricing and WhatsApp support when plans change.
                  </p>
                </div>
                <div className="pt-4 flex flex-wrap gap-2.5">
                  <Link to="/enroll">
                    <Button variant="outline" className="min-h-[44px] rounded-xl gap-1.5">
                      <span>Client Signup</span>
                      <ChevronRight size={15} />
                    </Button>
                  </Link>
                  <Link to="/download">
                    <Button variant="ghost" className="min-h-[44px] rounded-xl text-[#212E61]">
                      Get App &amp; WhatsApp
                    </Button>
                  </Link>
                </div>
              </div>
            </div>

            <div className="bg-white border border-[#E6EAF0] rounded-2xl overflow-hidden shadow-xs flex flex-col justify-between">
              <div className="aspect-[16/9] w-full overflow-hidden bg-[#EAE6DF]">
                <img
                  src={vacsAcademyImg}
                  alt="VACS Caregiver Training Academy instructor guiding uniformed healthcare learners"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover object-top"
                />
              </div>
              <div className="p-6 sm:p-8 space-y-2 flex-1 flex flex-col justify-between">
                <div className="space-y-2">
                  <p className="text-xs font-bold uppercase tracking-wider text-[#86602B]">
                    For Caregivers &amp; Training Academy
                  </p>
                  <h3 className="text-xl font-bold text-[#212E61]">
                    Fair Rank Pay &amp; Practical Training
                  </h3>
                  <p className="text-[15px] sm:text-sm text-[#667085] leading-relaxed">
                    Good care takes patience, steady hands, and honesty. VACS gives you clear shift rules, fair pay tied to your rank, and practical school training from PCA to SCA II.
                  </p>
                </div>
                <div className="pt-4 flex flex-wrap gap-2.5">
                  <Link to="/careers">
                    <Button variant="outline" className="min-h-[44px] rounded-xl gap-1.5">
                      <span>Join Our Care Team</span>
                      <ChevronRight size={15} />
                    </Button>
                  </Link>
                  <Link to="/dashboard/academy">
                    <Button variant="ghost" className="min-h-[44px] rounded-xl text-[#212E61]">
                      Visit Academy
                    </Button>
                  </Link>
                </div>
              </div>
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
              <p className="text-[15px] sm:text-sm text-[#667085] leading-relaxed">
                Our Tier 5 standby plan keeps your file ready. Call anytime for a 2 to 4 hour caregiver arrival when backup daily support is needed.
              </p>
            </div>
            <div className="flex flex-wrap gap-3 shrink-0">
              <Link to="/plans">
                <Button variant="outline" className="min-h-[44px] rounded-xl">
                  Compare Care Plans
                </Button>
              </Link>
              <Link to="/enroll">
                <Button className="min-h-[44px] rounded-xl gap-2">
                  <CheckCircle2 size={16} />
                  Client Signup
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
              className="relative w-full max-w-lg max-h-[90dvh] overflow-y-auto bg-white rounded-2xl shadow-2xl p-5 sm:p-8 border border-[#E6EAF0]"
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
                  title="Client Signup & Care Request"
                  description="Sign up as a client and share home care needs for an RN Supervisor to review."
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
                  title="Apply as PCA / HCA / SCA Caregiver"
                  description="Submit your caregiver application and verification credentials."
                  path="/careers/apply?role=PCA"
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
