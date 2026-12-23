import React, { useState, useEffect } from "react";
import MainLayout from "../../components/layout/MainLayout";
import { SEOHead } from "../../components/SEOHead";
import { Stethoscope, Heart, Zap, Shield, ChevronRight, Activity, Users, Clock, CheckCircle2 } from "lucide-react";
import { Button } from "../../components/ui/Button";
import { Link } from "react-router-dom";
import { db } from "../../lib/firebase";
import { doc, onSnapshot } from "firebase/firestore";
import servicesCareTeamImg from "../../assets/images/services_care_team_1797170692894.jpg";

const IconMap: Record<string, React.ReactNode> = {
  Users: <Users className="text-[#212E61]" />,
  Zap: <Zap className="text-[#86602B]" />,
  Activity: <Activity className="text-[#212E61]" />,
  Shield: <Shield className="text-[#86602B]" />,
  Stethoscope: <Stethoscope className="text-[#212E61]" />,
  Heart: <Heart className="text-[#86602B]" />,
  Clock: <Clock className="text-[#212E61]" />,
};

export default function ServicesPage() {
  const [cmsData, setCmsData] = useState<any>(null);

  useEffect(() => {
    const unsub = onSnapshot(doc(db, "cms", "services"), (snap) => {
      if (snap.exists()) setCmsData(snap.data());
    });
    return unsub;
  }, []);

  const defaultServices = [
    {
      title: "Senior Companion Care",
      desc: "Warm daily help with approved meals, friendly conversation, errands, and safe walks at home.",
      icon: "Users",
      features: ["Reheating Approved Meals", "Medication Reminders", "Guided Walks", "Light Housekeeping"],
    },
    {
      title: "Assisted Daily Living & Transfers",
      desc: "Helpful non-medical daily support for bathing, grooming, safe transfers, and comfortable home routines.",
      icon: "Zap",
      features: ["Mobility & Transfers", "Bathing & Grooming", "Household Support", "RN Quality Check-In"],
    },
    {
      title: "Daily Wellness Observation",
      desc: "Routine non-diagnostic home observation logs for temperature, pulse, blood pressure, and blood sugar readings.",
      icon: "Activity",
      features: ["Wellness Log Entries", "Hydration & Meal Notes", "Safety Escalation Checks", "Personal Nurse / Hospital Link"],
    },
    {
      title: "Memory & Routine Support",
      desc: "Calm, patient caregivers who guide daily household routines and give family members non-medical respite.",
      icon: "Shield",
      features: ["Home Safety Checks", "Gentle Mind Activities", "Family Respite Support", "7-Day Caregiver Rotation"],
    },
  ];

  const services = cmsData?.list
    ? cmsData.list.filter((s: any) => s.status !== false)
    : defaultServices;

  return (
    <MainLayout>
      <SEOHead
        title="Caregiver Service & Home Caregiver Support | VACS"
        description="Book a dependable home caregiver service in Nigeria: companionship, personal care, meal prep, errands, and live-in home caregiver support."
        keywords="caregiver service, home caregiver, live-in home caregiver, non-medical caregiver service Nigeria, senior companion care Owerri Lagos Abuja"
        canonicalPath="/services"
        schema={{
          "@type": "Service",
          name: "VACS Non-Medical Home Caregiver Service",
          serviceType: [
            "Home Caregiver Service",
            "Live-In Home Caregiver",
            "Senior Companion Care",
            "Personal Care & Daily Living Assistance",
          ],
          provider: {
            "@type": "LocalBusiness",
            name: "Visiting Angels Caregivers Solutions (VACS Nigeria)",
            url: "https://visitingangels.com.ng",
          },
          areaServed: [
            { "@type": "City", name: "Owerri" },
            { "@type": "City", name: "Lagos" },
            { "@type": "City", name: "Abuja" },
            { "@type": "Country", name: "Nigeria" },
          ],
          description:
            "Non-medical home caregiver service and live-in daily living support across Nigeria with Registered Nurse quality-of-care oversight.",
        }}
      />
      <section className="pt-20 sm:pt-24 lg:pt-32 pb-16 px-4 sm:px-6 lg:px-8 bg-[#F7F8FA]">
        <div className="max-w-7xl mx-auto space-y-12">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-8">
            <div className="max-w-2xl space-y-3">
              <p className="text-xs font-bold uppercase tracking-wider text-[#86602B]">
                Non-Medical Home Caregiver Service
              </p>
              <h1 className="text-[clamp(2rem,4vw,3.25rem)] font-extrabold text-[#212E61] tracking-tight leading-tight break-words">
                {cmsData?.headerTitle || "Quality-Guided"}{" "}
                <span className="text-[#86602B]">{cmsData?.headerHighlight || "Non-Medical"}</span> Home Care
              </h1>
              <p className="text-base text-[#667085] leading-relaxed">
                {cmsData?.headerSummary ||
                  "VACS provides a trusted, strictly non-medical caregiver service at home—including hourly visits and live-in home caregiver support. Registered Nurse Supervisors oversee training, care quality standards, and safety escalations."}
              </p>
            </div>
            <div className="flex gap-4 shrink-0">
              <div className="px-6 py-4 bg-white rounded-2xl border border-[#E6EAF0] text-center shadow-sm">
                <p className="text-2xl font-extrabold text-[#212E61] tabular-nums">05</p>
                <p className="text-xs font-semibold text-[#667085] mt-0.5">Care Tiers</p>
              </div>
              <div className="px-6 py-4 bg-[#212E61] rounded-2xl text-center text-white shadow-sm">
                <p className="text-2xl font-extrabold text-[#CEA663]">RN</p>
                <p className="text-xs font-semibold text-[#E6EAF0]/80 mt-0.5">Quality Oversight</p>
              </div>
            </div>
          </div>

          <div className="rounded-2xl overflow-hidden border border-[#E6EAF0] bg-white shadow-sm grid grid-cols-1 lg:grid-cols-12 items-center">
            <div className="lg:col-span-7 aspect-[16/9] lg:aspect-[16/10] w-full overflow-hidden">
              <img
                src={servicesCareTeamImg}
                alt="VACS caregiver assisting an older Nigerian adult safely walk across a bright living room"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="lg:col-span-5 p-6 sm:p-8 space-y-3">
              <p className="text-xs font-bold uppercase tracking-wider text-[#0F4C5C]">
                Comfort &amp; Safety First
              </p>
              <h2 className="text-xl sm:text-2xl font-bold text-[#212E61] leading-snug">
                Calm Daily Routines Inside Familiar Nigerian Homes
              </h2>
              <p className="text-sm text-[#667085] leading-relaxed">
                Every visit matches your loved one&apos;s pace. Caregivers help with safe walks, warm meals, and daily hygiene, with nurse quality reviews.
              </p>
              <div className="pt-1">
                <Link to="/enroll">
                  <Button size="sm" className="rounded-xl gap-1.5">
                    Request Care Setup <ChevronRight size={15} />
                  </Button>
                </Link>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {services.map((s: any, i: number) => (
              <ServiceCard key={i} {...s} />
            ))}
          </div>

          <div className="bg-[#EEF6F6] border border-[#A3C7CF] rounded-2xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center gap-4">
            <div className="w-10 h-10 rounded-xl bg-[#212E61] text-[#CEA663] flex items-center justify-center shrink-0">
              <Shield size={20} />
            </div>
            <p className="text-xs sm:text-sm text-[#263044] leading-relaxed">
              <strong className="text-[#212E61]">Non-Medical Care Notice:</strong> Visiting Angels Caregivers Solutions (VACS) is a non-medical home care and care coordination provider. VACS does not operate as a hospital, clinic, or convalescent facility and does not provide medical diagnosis, clinical treatment, or emergency medical services.
            </p>
          </div>
        </div>
      </section>

      {/* CTA Section */}
      <section className="py-16 px-4 sm:px-6 lg:px-8 bg-white border-t border-[#E6EAF0]">
        <div className="max-w-5xl mx-auto bg-[#212E61] rounded-2xl p-8 sm:p-12 text-white text-center space-y-5 shadow-sm">
          <h2 className="text-2xl sm:text-3xl font-bold">Ready to Arrange Home Care?</h2>
          <p className="text-sm sm:text-base text-[#E6EAF0]/90 max-w-xl mx-auto leading-relaxed">
            Every family starts with a guided care assessment. Our RN Supervisor reviews your home support preferences and matches your loved one with the right caregiver.
          </p>
          <div className="flex flex-wrap justify-center gap-3 pt-2">
            <Link to="/enroll">
              <Button variant="gold" size="lg" className="rounded-xl">
                Client Signup
              </Button>
            </Link>
            <Link to="/plans">
              <Button
                variant="outline"
                size="lg"
                className="rounded-xl border-white/30 bg-transparent text-white hover:bg-white/10 hover:text-white"
              >
                View Care Plans
              </Button>
            </Link>
          </div>
        </div>
      </section>
    </MainLayout>
  );
}

function ServiceCard({ title, desc, icon, features }: any) {
  const featureList = Array.isArray(features)
    ? features
    : typeof features === "string"
      ? features.split(",").map((s: string) => s.trim()).filter(Boolean)
      : [];
  const isUrl = typeof icon === "string" && (icon.startsWith("http") || icon.includes("/"));
  const iconElement = isUrl ? (
    <img src={icon} alt={title} className="w-7 h-7 object-contain" referrerPolicy="no-referrer" />
  ) : typeof icon === "string" ? (
    IconMap[icon] || IconMap["Users"]
  ) : icon ? (
    React.cloneElement(icon, { size: 24 })
  ) : (
    IconMap["Users"]
  );

  return (
    <div className="bg-white p-7 sm:p-8 rounded-2xl border border-[#E6EAF0] shadow-sm hover:border-[#212E61]/30 transition-colors flex flex-col justify-between gap-6">
      <div className="space-y-4">
        <div className="w-12 h-12 bg-[#EEF6F6] rounded-xl flex items-center justify-center">
          {iconElement}
        </div>
        <h3 className="text-xl font-bold text-[#212E61]">{title}</h3>
        <p className="text-sm text-[#667085] leading-relaxed">{desc}</p>
        <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2 border-t border-[#E6EAF0]">
          {featureList.map((f: string, i: number) => (
            <li key={i} className="flex items-center gap-2 text-xs font-semibold text-[#263044]">
              <CheckCircle2 size={14} className="text-[#86602B] shrink-0" />
              <span>{f}</span>
            </li>
          ))}
        </ul>
      </div>
      <div className="flex justify-end">
        <Link to="/enroll">
          <Button variant="outline" size="sm" className="rounded-xl gap-1.5">
            Client Signup <ChevronRight size={15} />
          </Button>
        </Link>
      </div>
    </div>
  );
}
