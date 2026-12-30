import React, { useState, useEffect } from "react";
import MainLayout from "../../components/layout/MainLayout";
import { SEOHead } from "../../components/SEOHead";
import { ShieldCheck, Heart } from "lucide-react";
import { db } from "../../lib/firebase";
import { doc, onSnapshot } from "firebase/firestore";
import { Link } from "react-router-dom";
import { Button } from "../../components/ui/Button";
import { sanitizeCmsAbout } from "../../lib/cmsDefaults";
import aboutVacsLegacyImg from "../../assets/images/about_vacs_legacy_1797170693407.jpg";

export default function AboutPage() {
  const [cmsData, setCmsData] = useState<any>(null);

  useEffect(() => {
    const unsub = onSnapshot(doc(db, "cms", "about"), (snap) => {
      if (snap.exists()) setCmsData(snap.data());
    });
    return unsub;
  }, []);

  const cleanAbout = sanitizeCmsAbout(cmsData);

  return (
    <MainLayout>
      <SEOHead
        title="About VACS | Trusted Home Caregiver Service Nigeria"
        description="Learn how Visiting Angels Caregivers Solutions delivers safe, structured, supervised non-medical home caregiver services from New Owerri across Nigeria."
        keywords="home caregiver, caregiver service Nigeria, Visiting Angels Caregivers Solutions, New Owerri home care, live-in home caregiver agency Owerri Lagos Abuja"
        canonicalPath="/about"
        schema={{
          "@type": "AboutPage",
          name: "About VACS | Trusted Home Caregiver Service Nigeria",
          description:
            "Visiting Angels Caregivers Solutions (VACS) delivers safe, structured, supervised non-medical home caregiver services from New Owerri across Nigeria.",
        }}
      />
      <section className="pt-20 sm:pt-24 lg:pt-32 pb-16 px-4 sm:px-6 lg:px-8 bg-[#F7F8FA]">
        <div className="max-w-7xl mx-auto space-y-16">
          <div className="text-center max-w-3xl mx-auto space-y-4">
            <p className="text-xs font-bold uppercase tracking-wider text-[#86602B]">
              {cleanAbout.tagline}
            </p>
            <h1 className="text-[clamp(2rem,4vw,3.25rem)] font-extrabold text-[#212E61] tracking-tight leading-tight break-words">
              {cleanAbout.title}
            </h1>
            <p className="text-base sm:text-lg text-[#667085] leading-relaxed">
              {cleanAbout.description}
            </p>
          </div>

          {/* Mission Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="bg-white p-8 sm:p-10 rounded-2xl border border-[#E6EAF0] shadow-sm space-y-4">
              <div className="w-12 h-12 rounded-xl bg-[#F7F0E4] text-[#86602B] flex items-center justify-center">
                <Heart size={24} />
              </div>
              <h2 className="text-2xl font-bold text-[#212E61]">Our Mission</h2>
              <p className="text-sm sm:text-base text-[#667085] leading-relaxed">
                {cleanAbout.missionText}
              </p>
            </div>
            <div className="bg-[#212E61] p-8 sm:p-10 rounded-2xl text-white shadow-sm space-y-4">
              <div className="w-12 h-12 rounded-xl bg-white/10 text-[#CEA663] flex items-center justify-center">
                <ShieldCheck size={24} />
              </div>
              <h2 className="text-2xl font-bold text-white">Care Integrity</h2>
              <p className="text-sm sm:text-base text-[#E6EAF0]/90 leading-relaxed">
                {cleanAbout.integrityText}
              </p>
            </div>
          </div>

          {/* Metrics Band */}
          <div className="bg-[#212E61] rounded-2xl p-8 sm:p-12 text-white grid grid-cols-2 lg:grid-cols-4 gap-8 text-center">
            <StatItem value="100%" label="Nurse Reviewed Updates" />
            <StatItem value="Vetted" label="Experienced Caregivers" />
            <StatItem value="24/7" label="On-Call Family Support" />
            <StatItem value="7-Day" label="Safe Caregiver Rotation" />
          </div>
        </div>
      </section>

      {/* Leadership */}
      <section className="py-16 sm:py-20 px-4 sm:px-6 lg:px-8 bg-white border-t border-[#E6EAF0]">
        <div className="max-w-7xl mx-auto space-y-10">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center bg-[#F7F8FA] border border-[#E6EAF0] rounded-2xl overflow-hidden">
            <div className="lg:col-span-6 aspect-[4/3] w-full overflow-hidden">
              <img
                src={aboutVacsLegacyImg}
                alt="VACS nursing leadership speaking with care supervisors inside the clinical coordination office"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="lg:col-span-6 p-6 sm:p-8 space-y-3">
              <p className="text-xs font-bold uppercase tracking-wider text-[#86602B]">
                Accountable Supervision
              </p>
              <h2 className="text-2xl sm:text-3xl font-bold text-[#212E61]">
                Care &amp; Operations Leadership
              </h2>
              <p className="text-sm sm:text-base text-[#667085] leading-relaxed">
                Based in Owerri, Imo State, our Registered Nurses and operations team oversee caregiver vetting, daily safety logs, and direct family check-ins across Nigeria.
              </p>
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <LeaderCard
              initials="CE"
              name="RN Chidinma Eze"
              role="Lead RN Supervisor (Quality & Safety)"
              badge="Non-Medical Care Standards"
            />
            <LeaderCard
              initials="PI"
              name="Princewill Iwuoha"
              role="Director of Operations"
              badge="Agency Oversight"
            />
            <LeaderCard
              initials="NN"
              name="Nkechi Nwankwo"
              role="Care Coordinator"
              badge="Scheduling & Caregiver Support"
            />
          </div>

          <div className="bg-[#EEF6F6] border border-[#A3C7CF] rounded-2xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center gap-4">
            <div className="w-10 h-10 rounded-xl bg-[#212E61] text-[#CEA663] flex items-center justify-center shrink-0">
              <ShieldCheck size={20} />
            </div>
            <p className="text-xs sm:text-sm text-[#263044] leading-relaxed">
              <strong className="text-[#212E61]">Non-Medical Care Notice:</strong> Visiting Angels Caregivers Solutions (VACS) is strictly a non-medical home care and care coordination provider. Registered Nurse Supervisors oversee caregiver training, care quality standards, and safety escalations — VACS is not a hospital, clinic, or clinical treatment provider.
            </p>
          </div>

          <div className="flex flex-wrap justify-center gap-3 pt-2">
            <Link to="/plans">
              <Button variant="outline" size="lg" className="min-h-[46px] rounded-xl">
                Explore Care Plans
              </Button>
            </Link>
            <Link to="/enroll">
              <Button size="lg" className="min-h-[46px] rounded-xl">
                Client Signup
              </Button>
            </Link>
          </div>
        </div>
      </section>
    </MainLayout>
  );
}

function StatItem({ value, label }: { value: string; label: string }) {
  return (
    <div className="space-y-1">
      <span className="text-3xl sm:text-4xl font-extrabold text-[#CEA663] tabular-nums block">
        {value}
      </span>
      <span className="text-xs font-semibold uppercase tracking-wider text-[#E6EAF0]/80 block">
        {label}
      </span>
    </div>
  );
}

function LeaderCard({ initials, name, role, badge }: any) {
  return (
    <div className="bg-[#F7F8FA] border border-[#E6EAF0] rounded-2xl p-6 space-y-4">
      <div className="w-14 h-14 rounded-xl bg-[#212E61] text-white flex items-center justify-center text-lg font-bold">
        {initials}
      </div>
      <div>
        <p className="text-xs font-semibold text-[#86602B]">{badge}</p>
        <h3 className="text-lg font-bold text-[#212E61] mt-1">{name}</h3>
        <p className="text-sm text-[#667085] mt-0.5">{role}</p>
      </div>
    </div>
  );
}
