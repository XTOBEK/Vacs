import React, { useState, useEffect } from "react";
import MainLayout from "../../components/layout/MainLayout";
import { SEOHead } from "../../components/SEOHead";
import { Stethoscope, Heart, Zap, Shield, ChevronRight, Activity, Users, Clock, CheckCircle2 } from "lucide-react";
import { Button } from "../../components/ui/Button";
import { Link } from "react-router-dom";
import { db } from "../../lib/firebase";
import { doc, onSnapshot } from "firebase/firestore";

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
      title: "Home Return & Comfort Care",
      desc: "Helpful daily support after a hospital stay or sudden weakness at home.",
      icon: "Zap",
      features: ["Mobility & Transfers", "Daily Wellness Checks", "Bathing & Dressing", "Nurse Check In Summary"],
    },
    {
      title: "Daily Wellness Checks",
      desc: "Regular home checks for temperature, pulse, blood pressure, and blood sugar.",
      icon: "Activity",
      features: ["Blood Sugar Tracking", "BP & Pulse Checks", "Tray Service & Hydration", "Personal Nurse / Hospital"],
    },
    {
      title: "Memory & Routine Support",
      desc: "Calm, gentle caregivers who guide daily routines and give family members rest.",
      icon: "Shield",
      features: ["Home Safety Checks", "Gentle Mind Activities", "Family Relief Support", "7-Day Caregiver Rotation"],
    },
  ];

  const services = cmsData?.list
    ? cmsData.list.filter((s: any) => s.status !== false)
    : defaultServices;

  return (
    <MainLayout>
      <SEOHead
        title="Professional Home Care & Caregiver Services in Nigeria | VACS"
        description="Explore VACS home care services including elderly companionship, post-operative recovery, vitals tracking, and nurse-supervised daily care in Nigeria."
        schema={{
          "@type": "WebPage",
          "name": "VACS Professional Home Care Services",
          "description": "RN-supervised non-medical home care services across Nigeria."
        }}
      />
      <section className="pt-28 sm:pt-32 pb-16 px-4 sm:px-6 lg:px-8 bg-[#F7F8FA]">
        <div className="max-w-7xl mx-auto space-y-12">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-8">
            <div className="max-w-2xl space-y-3">
              <p className="text-xs font-bold uppercase tracking-wider text-[#86602B]">
                Our Home Care Services
              </p>
              <h1 className="text-[clamp(2rem,4vw,3.25rem)] font-extrabold text-[#212E61] tracking-tight leading-tight break-words">
                {cmsData?.headerTitle || "Nurse Supervised"}{" "}
                <span className="text-[#86602B]">{cmsData?.headerHighlight || "Personal"}</span> Home Care
              </h1>
              <p className="text-base text-[#667085] leading-relaxed">
                {cmsData?.headerSummary ||
                  "VACS provides safe non-medical help at home. Registered Nurses review daily updates and escalate urgent medical needs quickly."}
              </p>
            </div>
            <div className="flex gap-4 shrink-0">
              <div className="px-6 py-4 bg-white rounded-2xl border border-[#E6EAF0] text-center shadow-sm">
                <p className="text-2xl font-extrabold text-[#212E61] tabular-nums">05</p>
                <p className="text-xs font-semibold text-[#667085] mt-0.5">Care Tiers</p>
              </div>
              <div className="px-6 py-4 bg-[#212E61] rounded-2xl text-center text-white shadow-sm">
                <p className="text-2xl font-extrabold text-[#CEA663]">RN</p>
                <p className="text-xs font-semibold text-[#E6EAF0]/80 mt-0.5">Supervised</p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {services.map((s: any, i: number) => (
              <ServiceCard key={i} {...s} />
            ))}
          </div>
        </div>
      </section>

      {/* CTA Section */}
      <section className="py-16 px-4 sm:px-6 lg:px-8 bg-white border-t border-[#E6EAF0]">
        <div className="max-w-5xl mx-auto bg-[#212E61] rounded-2xl p-8 sm:p-12 text-white text-center space-y-5 shadow-sm">
          <h2 className="text-2xl sm:text-3xl font-bold">Ready to Arrange Home Care?</h2>
          <p className="text-sm sm:text-base text-[#E6EAF0]/90 max-w-xl mx-auto leading-relaxed">
            Every family starts with a quick nurse review. We match your loved one with the right caregiver and care plan.
          </p>
          <div className="flex flex-wrap justify-center gap-3 pt-2">
            <Link to="/enroll">
              <Button variant="gold" size="lg" className="rounded-xl">
                Start Care Assessment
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
            Request Care Assessment <ChevronRight size={15} />
          </Button>
        </Link>
      </div>
    </div>
  );
}
