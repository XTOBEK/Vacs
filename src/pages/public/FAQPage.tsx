import React, { useState, useEffect } from "react";
import MainLayout from "../../components/layout/MainLayout";
import { SEOHead } from "../../components/SEOHead";
import { Link } from "react-router-dom";
import { Plus, Minus, Stethoscope, Zap, Heart, MessageSquare } from "lucide-react";
import { cn } from "../../lib/utils";
import { db } from "../../lib/firebase";
import { doc, onSnapshot } from "firebase/firestore";
import { Button } from "../../components/ui/Button";

const IconMap: Record<string, React.ReactNode> = {
  General: <MessageSquare size={18} className="text-[#212E61]" />,
  Care: <Stethoscope size={18} className="text-[#212E61]" />,
  Billing: <Zap size={18} className="text-[#86602B]" />,
  Standard: <Heart size={18} className="text-[#86602B]" />,
};

export default function FAQPage() {
  const [cmsData, setCmsData] = useState<any>(null);

  useEffect(() => {
    const unsub = onSnapshot(doc(db, "cms", "faq"), (snap) => {
      if (snap.exists()) setCmsData(snap.data());
    });
    return unsub;
  }, []);

  const defaultFaqs = [
    {
      question: "What is VACS and how is it different from standard agencies?",
      answer:
        "Visiting Angels Caregivers Solutions (VACS) pairs trained non-medical caregivers with Registered Nurse Supervisors focused on non-medical care quality, caregiver coaching, and safety escalation checks. Families receive daily care activity logs and clear escalation to your Personal Nurse or Preferred Hospital when medical attention is needed.",
      category: "Care",
    },
    {
      question: "What care plans and rates does VACS offer in Nigeria?",
      answer:
        "VACS offers regular monthly non-medical home care across Tiers 1 to 4 (₦100,000 to ₦240,000 per month base rates), plus Tier 5 Call-In Standby for solo-living clients (₦25,000 monthly standby retainer with 2 to 4 hour rapid 24-hour live-in non-medical respite dispatch at ₦10,500/day, ₦31,500 for 3 days, ₦70,000/week, or ₦140,000 for 14 days).",
      category: "Billing",
    },
    {
      question: "Do you provide hospital, clinic, emergency medical, or diagnostic services?",
      answer:
        "No. VACS is strictly a non-medical home care and care coordination service. Caregivers assist with bathing, meals, mobility, medication reminders, laundry, cleaning, companionship, and wellness observation logs. VACS is not a hospital or clinic, and urgent medical needs are escalated immediately to your Personal Nurse, Preferred Hospital, or emergency services.",
      category: "General",
    },
    {
      question: "How do you screen caregivers and handle 24-hour live-in rotation?",
      answer:
        "Every caregiver passes Nigerian identity verification (NIN, masked BVN, school credentials, bank account, and 2 verified guarantors) plus a Care Kit check and VACS Academy non-medical training. For 24-hour live-in care, VACS enforces a mandatory 7-day caregiver rotation to prevent fatigue.",
      category: "Standard",
    },
  ];

  const faqs =
    cmsData?.list && cmsData.list.length > 0
      ? [...cmsData.list].sort(
          (a: any, b: any) => (Number(a.sort_order) || 0) - (Number(b.sort_order) || 0)
        )
      : defaultFaqs;

  return (
    <MainLayout>
      <SEOHead
        title="Home Caregiver & Live-In Care FAQ | VACS Nigeria"
        description="Get clear answers about VACS home caregiver service pricing, vetting, live-in home caregiver schedules, and caregiver jobs in Nigeria."
        keywords="home caregiver FAQ, live-in home caregiver schedule, caregiver service cost Nigeria, caregiver jobs FAQ, VACS Nigeria"
        canonicalPath="/faq"
        schema={{
          "@type": "FAQPage",
          name: "Home Caregiver & Live-In Care FAQ | VACS Nigeria",
          description:
            "Clear answers about VACS non-medical home caregiver service pricing, vetting, live-in schedules, and caregiver jobs in Nigeria.",
        }}
      />
      <section className="pt-20 sm:pt-24 lg:pt-32 pb-20 px-4 sm:px-6 lg:px-8 bg-[#F7F8FA]">
        <div className="max-w-4xl mx-auto space-y-12">
          <div className="text-center space-y-3">
            <p className="text-xs font-bold uppercase tracking-wider text-[#86602B]">
              Help Center
            </p>
            <h1 className="text-[clamp(2rem,4vw,3rem)] font-extrabold text-[#212E61] tracking-tight">
              Care &amp; Service FAQ
            </h1>
            <p className="text-base text-[#667085] max-w-xl mx-auto">
              Clear answers about VACS non-medical home care, Nigeria pricing, 7-day live-in rotation, and structured quality supervision.
            </p>
          </div>

          <div className="space-y-4">
            {faqs.map((faq: any, index: number) => (
              <FAQItem key={index} {...faq} />
            ))}
          </div>

          <div className="p-8 sm:p-10 bg-[#212E61] rounded-2xl text-white flex flex-col sm:flex-row sm:items-center justify-between gap-6">
            <div className="space-y-1.5">
              <h2 className="text-2xl font-bold tracking-tight">Still Have Questions?</h2>
              <p className="text-sm text-[#E6EAF0]/90 max-w-md">
                Our care coordinator and Registered Nurse team is ready to help families across Nigeria.
              </p>
            </div>
            <Link to="/contact" className="shrink-0">
              <Button variant="gold" size="lg" className="rounded-xl">
                Contact VACS Support
              </Button>
            </Link>
          </div>
        </div>
      </section>
    </MainLayout>
  );
}

function FAQItem({ question, answer, category, icon }: any) {
  const [isOpen, setIsOpen] = useState(false);
  const matchedIcon = icon || IconMap[category] || IconMap["General"];

  return (
    <div
      className={cn(
        "border rounded-2xl p-5 sm:p-6 transition-colors",
        isOpen ? "bg-white border-[#212E61]/40 shadow-sm" : "bg-white border-[#E6EAF0] hover:border-[#212E61]/25"
      )}
    >
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        aria-expanded={isOpen}
        className="w-full flex items-center justify-between gap-4 text-left cursor-pointer"
      >
        <div className="flex items-center gap-4 min-w-0">
          <div
            className={cn(
              "w-10 h-10 rounded-xl flex items-center justify-center shrink-0 transition-colors",
              isOpen ? "bg-[#212E61] text-white" : "bg-[#EEF6F6] text-[#212E61]"
            )}
          >
            {matchedIcon}
          </div>
          <h3 className="text-base sm:text-lg font-bold text-[#212E61] break-words">
            {question}
          </h3>
        </div>
        <div
          className={cn(
            "shrink-0 w-9 h-9 rounded-full flex items-center justify-center transition-colors",
            isOpen ? "bg-[#F7F0E4] text-[#86602B]" : "bg-[#F7F8FA] text-[#667085]"
          )}
        >
          {isOpen ? <Minus size={18} /> : <Plus size={18} />}
        </div>
      </button>
      {isOpen && (
        <div className="pt-4 mt-4 border-t border-[#E6EAF0]">
          <p className="text-sm text-[#667085] leading-relaxed">{answer}</p>
        </div>
      )}
    </div>
  );
}
