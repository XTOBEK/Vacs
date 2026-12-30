import React from "react";
import { Link } from "react-router-dom";
import MainLayout from "../../components/layout/MainLayout";
import { SEOHead } from "../../components/SEOHead";
import { Button } from "../../components/ui/Button";
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  GraduationCap,
  HeartHandshake,
  MapPin,
  MessageCircle,
  Phone,
  ShieldCheck,
  Users,
} from "lucide-react";
import { VACS_CANONICAL_CONTACT } from "../../lib/cmsDefaults";

const NEW_OWERRI_AREAS = [
  "New Owerri",
  "Ogbosisi Road",
  "Umuguma",
  "Works Layout",
  "Irete",
  "World Bank Housing Estate",
  "Owerri Municipal",
  "Nekede",
];

const SUPPORT_SERVICES = [
  {
    title: "Daily Living & Personal Support",
    description:
      "Dignified help with bathing, grooming, dressing, safe transfers, and steady daily routines at home.",
  },
  {
    title: "Meals, Errands & Light Housekeeping",
    description:
      "Fresh home meal prep, grocery errands, laundry, tidy living spaces, and timely routine reminders.",
  },
  {
    title: "24-Hour Live-In & Respite Rotation",
    description:
      "Round-the-clock non-medical companionship with a structured 7-day caregiver rotation to keep support fresh and attentive.",
  },
  {
    title: "Structured Supervision & Family Updates",
    description:
      "Time-stamped daily care activity logs reviewed by our New Owerri team so families near and abroad stay informed.",
  },
];

export default function NewOwerriPage() {
  const fullAddress = VACS_CANONICAL_CONTACT.address;
  const rawPhone = VACS_CANONICAL_CONTACT.phone;
  const telHref = `tel:${rawPhone.replace(/[^+\d]/g, "")}`;
  const whatsappHref =
    "https://wa.me/2348062146613?text=Hello%20VACS%20New%20Owerri%20Head%20Office%2C%20I%20would%20like%20to%20arrange%20non-medical%20home%20care.";

  return (
    <MainLayout>
      <SEOHead
        title="Home Care in New Owerri, Imo State | VACS Head Office"
        description="Structured, supervised non-medical home care from our New Owerri head office at Unit #1, FXHH+8X5, Ogbosisi / Umuguma Road corridor, 460281."
        keywords="New Owerri home care, home caregiver New Owerri, Umuguma caregiver service, Ogbosisi Road home care, Imo State non-medical home care, VACS 460281"
        canonicalPath="/new-owerri"
        schema={[
          {
            "@type": "LocalBusiness",
            "@id": "https://visitingangels.com.ng/new-owerri#office",
            name: "Visiting Angels Caregivers Solutions (VACS) — New Owerri Head Office",
            alternateName: ["VACS New Owerri", "VACS Nigeria HQ"],
            url: "https://visitingangels.com.ng/new-owerri",
            logo: "https://visitingangels.com.ng/pwa-512x512.png",
            description:
              "Structured, supervised non-medical home care, live-in companionship, and certified VACS E-Academy training headquartered in New Owerri, Imo State.",
            telephone: "+2348062146613",
            address: {
              "@type": "PostalAddress",
              streetAddress: "Unit #1, FXHH+8X5, Ogbosisi Road / Umuguma Road corridor",
              addressLocality: "New Owerri",
              addressRegion: "Imo State",
              postalCode: "460281",
              addressCountry: "NG",
            },
            areaServed: NEW_OWERRI_AREAS.map((area) => ({
              "@type": "Place",
              name: `${area}, Imo State, Nigeria`,
            })),
          },
          {
            "@type": "Service",
            name: "Non-Medical Home Care in New Owerri & Umuguma",
            areaServed: "New Owerri, Imo State, Nigeria",
            provider: {
              "@type": "LocalBusiness",
              name: "Visiting Angels Caregivers Solutions (VACS) — New Owerri Head Office",
            },
          },
        ]}
      />

      <div className="min-h-dvh bg-[#F7F8FA] pt-20 sm:pt-24 lg:pt-32 pb-20 px-4 sm:px-6 lg:px-8 font-sans text-[#263044]">
        <div className="max-w-7xl mx-auto space-y-14">
          {/* Hero */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            <div className="lg:col-span-7 space-y-5">
              <p className="text-xs font-bold uppercase tracking-wider text-[#86602B]">
                New Owerri Head Office · Imo State 460281
              </p>
              <h1 className="text-[clamp(2rem,4vw,3.1rem)] font-extrabold text-[#212E61] tracking-tight leading-tight">
                Trusted Non-Medical Home Care in New Owerri
              </h1>
              <p className="text-base text-[#667085] leading-relaxed max-w-2xl">
                Headquartered along the Ogbosisi Road / Umuguma Road corridor in New Owerri, Visiting Angels Caregivers Solutions (VACS) provides structured, supervised daily living support, live-in companionship, and certified VACS E-Academy training across Imo State and Nigeria.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <Link to="/enroll">
                  <Button size="lg" className="min-h-[46px] rounded-xl gap-2">
                    <span>Book Home Care</span>
                    <ArrowRight size={17} />
                  </Button>
                </Link>
                <a
                  href={whatsappHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-2 min-h-[46px] px-5 rounded-xl bg-[#0F766E] hover:bg-[#0D5F58] text-white text-sm font-bold transition-colors"
                >
                  <MessageCircle size={18} />
                  <span>WhatsApp New Owerri Desk</span>
                </a>
                <Link to="/plans">
                  <Button variant="outline" size="lg" className="min-h-[46px] rounded-xl">
                    Compare Plans
                  </Button>
                </Link>
              </div>
            </div>

            {/* Verified Location Card */}
            <div className="lg:col-span-5 bg-[#212E61] text-white rounded-2xl p-6 sm:p-8 shadow-sm space-y-5">
              <div className="flex items-start gap-3">
                <div className="w-11 h-11 rounded-xl bg-white/10 text-[#CEA663] flex items-center justify-center shrink-0">
                  <MapPin size={22} />
                </div>
                <div className="space-y-1">
                  <p className="text-xs font-bold uppercase tracking-wider text-[#CEA663]">
                    Verified Headquarters
                  </p>
                  <h2 className="text-xl font-bold text-white">
                    New Owerri Head Office
                  </h2>
                </div>
              </div>

              <div className="p-4 rounded-xl bg-white/10 border border-white/15 space-y-2 text-sm text-[#E6EAF0]">
                <p className="font-semibold text-white leading-snug">{fullAddress}</p>
                <p className="text-xs text-[#E6EAF0]/80">
                  Google Plus Code: <strong className="text-[#CEA663]">FXHH+8X5</strong> · Postal Code:{" "}
                  <strong className="text-white">460281</strong>
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <a
                  href={telHref}
                  className="flex items-center gap-2 p-3 rounded-xl bg-white/10 hover:bg-white/15 transition-colors font-semibold text-white"
                >
                  <Phone size={15} className="text-[#CEA663] shrink-0" />
                  <span className="tabular-nums">{rawPhone}</span>
                </a>
                <div className="flex items-center gap-2 p-3 rounded-xl bg-white/10 font-semibold text-white">
                  <Clock size={15} className="text-[#CEA663] shrink-0" />
                  <span>24/7 Care Support Line</span>
                </div>
              </div>

              <p className="text-[11px] text-[#E6EAF0]/80 leading-relaxed pt-1 border-t border-white/15">
                Official domain: <strong className="text-white">visitingangels.com.ng</strong>. We operate exclusively from our New Owerri office along the Ogbosisi Road / Umuguma Road corridor.
              </p>
            </div>
          </div>

          {/* Services Grid */}
          <div className="space-y-6">
            <div className="max-w-2xl space-y-2">
              <p className="text-xs font-bold uppercase tracking-wider text-[#86602B]">
                What We Support
              </p>
              <h2 className="text-2xl sm:text-3xl font-bold text-[#212E61]">
                Practical Non-Medical Support at Home
              </h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {SUPPORT_SERVICES.map((item) => (
                <div
                  key={item.title}
                  className="bg-white border border-[#E6EAF0] rounded-2xl p-6 space-y-2.5 shadow-xs"
                >
                  <div className="flex items-center gap-2.5">
                    <CheckCircle2 size={18} className="text-[#065F46] shrink-0" />
                    <h3 className="text-base sm:text-lg font-bold text-[#212E61]">
                      {item.title}
                    </h3>
                  </div>
                  <p className="text-sm text-[#667085] leading-relaxed">
                    {item.description}
                  </p>
                </div>
              ))}
            </div>
          </div>

          {/* Service Corridor */}
          <div className="bg-white border border-[#E6EAF0] rounded-2xl p-6 sm:p-8 space-y-5">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#EEF6F6] text-[#212E61] flex items-center justify-center shrink-0">
                <Users size={20} />
              </div>
              <div className="space-y-1">
                <h2 className="text-xl font-bold text-[#212E61]">
                  Communities We Serve Around New Owerri
                </h2>
                <p className="text-sm text-[#667085]">
                  Rapid local coordination for families across Imo State, plus nationwide support in Lagos, Abuja, Port Harcourt, and Enugu.
                </p>
              </div>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {NEW_OWERRI_AREAS.map((area) => (
                <div
                  key={area}
                  className="px-3.5 py-2.5 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] text-xs font-semibold text-[#212E61] flex items-center gap-2"
                >
                  <MapPin size={13} className="text-[#86602B] shrink-0" />
                  <span>{area}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Cross-Links to Academy & Careers */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="bg-[#EEF6F6] border border-[#A3C7CF] rounded-2xl p-6 flex flex-col justify-between gap-4">
              <div className="space-y-2">
                <div className="w-11 h-11 rounded-xl bg-[#212E61] text-[#CEA663] flex items-center justify-center">
                  <GraduationCap size={20} />
                </div>
                <h3 className="text-lg font-bold text-[#212E61]">
                  Certified VACS E-Academy Training
                </h3>
                <p className="text-sm text-[#263044]/85 leading-relaxed">
                  Join our 4-level non-medical caregiver training program (PCA to SCA II) with online study modules and practical hands-on sessions.
                </p>
              </div>
              <Link to="/academy">
                <Button variant="outline" className="min-h-[44px] rounded-xl bg-white">
                  Explore E-Academy
                </Button>
              </Link>
            </div>

            <div className="bg-[#F7F0E4] border border-[#CEA663]/40 rounded-2xl p-6 flex flex-col justify-between gap-4">
              <div className="space-y-2">
                <div className="w-11 h-11 rounded-xl bg-[#212E61] text-[#CEA663] flex items-center justify-center">
                  <HeartHandshake size={20} />
                </div>
                <h3 className="text-lg font-bold text-[#212E61]">
                  Caregiver Jobs in New Owerri
                </h3>
                <p className="text-sm text-[#263044]/85 leading-relaxed">
                  Apply for day, night, and 7-day rotating live-in home caregiver roles with fair Naira pay and structured team support.
                </p>
              </div>
              <Link to="/careers">
                <Button className="min-h-[44px] rounded-xl">
                  View Open Roles
                </Button>
              </Link>
            </div>
          </div>

          {/* Non-Medical Notice */}
          <div className="bg-white border border-[#E6EAF0] rounded-2xl p-5 flex items-start gap-3">
            <ShieldCheck size={20} className="text-[#86602B] shrink-0 mt-0.5" />
            <p className="text-xs sm:text-sm text-[#667085] leading-relaxed">
              <strong className="text-[#212E61]">Non-Medical Care Notice:</strong> VACS provides structured, supervised non-medical home care, daily living assistance, and caregiver training. We are not a hospital or clinic and do not offer medical diagnosis or emergency clinical treatment.
            </p>
          </div>
        </div>
      </div>
    </MainLayout>
  );
}
