import React, { useState, useEffect } from "react";
import MainLayout from "../../components/layout/MainLayout";
import { motion, AnimatePresence } from "motion/react";
import { Link } from "react-router-dom";
import { Plus, Minus, Stethoscope, ShieldCheck, Zap, Heart, MessageSquare } from "lucide-react";
import { cn } from "../../lib/utils";
import { db } from "../../lib/firebase";
import { doc, onSnapshot } from "firebase/firestore";

const IconMap: Record<string, React.ReactNode> = {
  General: <MessageSquare size={20} className="text-blue-500" />,
  Care: <Stethoscope size={20} className="text-emerald-500" />,
  Billing: <Zap size={20} className="text-amber-500" />,
  Standard: <Heart size={20} className="text-rose-500" />
};

export default function FAQPage() {
  const [cmsData, setCmsData] = useState<any>(null);

  useEffect(() => {
    const unsub = onSnapshot(doc(db, "cms", "faq"), (doc) => {
      if (doc.exists()) setCmsData(doc.data());
    });
    return unsub;
  }, []);

  const defaultFaqs = [
    {
      question: "What is VACS and how is it different from standard agencies?",
      answer: "Visiting Angels Caregivers Solutions (VACS) pairs trained non-medical caregivers with Registered Nurse (RN) supervision. Families receive daily care activity logs, wellness readings reviewed by an RN, and clear escalation to your Personal Nurse or Preferred Hospital when needed.",
      category: "Care"
    },
    {
      question: "What are the 5 Nigeria Service Tiers (including Tier 5 Call-In Surge)?",
      answer: "VACS offers Tiers 1–4 for regular monthly home care (₦100,000 to ₦240,000/month base rates across HCA I to SCA II ranks), plus Tier 5 — Call In ? for solo-living clients (₦25,000/month standby retainer + 2 to 4 hour emergency 24-hour live-in dispatch at ₦10,500/day, ₦31,500 for 3 days, ₦70,000/week, or ₦140,000 for 14 days).",
      category: "Billing"
    },
    {
      question: "Do you give injections, IV drips, or hospital treatments?",
      answer: "No. VACS is strictly a non-medical home care service. Caregivers assist with bathing, meals, mobility, medication reminders, laundry, cleaning, and wellness readings. Urgent medical issues are escalated immediately to your Personal Nurse or Preferred Hospital.",
      category: "General"
    },
    {
      question: "How do you screen caregivers and handle 24-hour live-in rotation?",
      answer: "Every caregiver passes Nigerian KYC verification (NIN, masked BVN, WAEC/NECO/NABTEB, JAMB, bank account, and 2 verified guarantors) plus a Care Kit check. For 24-hour live-in care, VACS enforces a mandatory 7-day caregiver rotation to prevent fatigue.",
      category: "Standard"
    }
  ];

  const faqs = cmsData?.list && cmsData.list.length > 0
    ? [...cmsData.list].sort((a: any, b: any) => (Number(a.sort_order) || 0) - (Number(b.sort_order) || 0))
    : defaultFaqs;

  return (
    <MainLayout>
      <section className="pt-40 pb-24 px-6 bg-white">
        <div className="max-w-4xl mx-auto">
          <div className="text-center mb-24">
            <span className="text-[10px] font-black uppercase tracking-[0.4em] text-blue-600 mb-4 block underline decoration-4 underline-offset-4">Help Center</span>
            <h1 className="text-5xl md:text-7xl font-black text-slate-900 tracking-tighter italic uppercase mb-8">Care &amp; Service FAQ</h1>
            <p className="text-lg text-slate-500 font-medium max-w-xl mx-auto">Clear answers about VACS non-medical home care, Nigeria pricing, 7-day live-in rotation, and RN supervision.</p>
          </div>

          <div className="space-y-4">
            {faqs.map((faq, index) => (
              <FAQItem key={index} {...faq} />
            ))}
          </div>

          <div className="mt-24 p-12 bg-slate-900 rounded-[3rem] text-white overflow-hidden relative shadow-2xl">
            <div className="relative z-10">
              <h2 className="text-3xl font-black tracking-tighter mb-4 italic uppercase">Still Have Questions?</h2>
              <p className="text-slate-400 text-sm font-medium mb-8 max-w-md uppercase tracking-wider">Our dispatch and RN supervision team is ready to help families across Nigeria.</p>
              <Link to="/contact" className="inline-flex items-center justify-center h-14 px-10 bg-white text-slate-900 rounded-full text-[10px] font-black uppercase tracking-widest hover:scale-105 transition-all">Contact VACS Support</Link>
            </div>
            <Stethoscope size={200} className="absolute -bottom-20 -right-20 text-white/5 rotate-12" />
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
        "border rounded-[2.5rem] p-8 md:p-10 transition-all cursor-pointer group",
        isOpen ? "bg-slate-50 border-blue-200 shadow-xl shadow-blue-500/5 translate-x-2" : "bg-white border-slate-100 hover:border-slate-200"
      )}
      onClick={() => setIsOpen(!isOpen)}
    >
      <div className="flex items-center justify-between gap-6">
        <div className="flex items-center gap-6">
          <div className={cn(
            "w-12 h-12 rounded-2xl flex items-center justify-center transition-all",
            isOpen ? "bg-blue-600 text-white rotate-6" : "bg-slate-50 text-slate-400 group-hover:bg-slate-100"
          )}>
            {matchedIcon}
          </div>
          <h3 className={cn(
            "text-lg md:text-xl font-black tracking-tight transition-colors",
            isOpen ? "text-blue-600 italic" : "text-slate-900"
          )}>{question}</h3>
        </div>
        <div className={cn(
          "shrink-0 w-10 h-10 rounded-full flex items-center justify-center transition-all",
          isOpen ? "bg-blue-100 text-blue-600 rotate-180" : "bg-slate-100 text-slate-400"
        )}>
          {isOpen ? <Minus size={20} strokeWidth={3} /> : <Plus size={20} strokeWidth={3} />}
        </div>
      </div>
      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="overflow-hidden"
          >
            <div className="pt-8 pl-18 md:pl-18 border-t border-slate-200 mt-8">
              <p className="text-slate-500 font-medium leading-relaxed max-w-2xl">{answer}</p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
