import React, { useState, useEffect } from "react";
import MainLayout from "../../components/layout/MainLayout";
import { motion } from "motion/react";
import { ShieldCheck, Users, Activity, Heart } from "lucide-react";
import { db } from "../../lib/firebase";
import { doc, onSnapshot } from "firebase/firestore";

export default function AboutPage() {
  const [cmsData, setCmsData] = useState<any>(null);

  useEffect(() => {
    const unsub = onSnapshot(doc(db, "cms", "about"), (doc) => {
      if (doc.exists()) setCmsData(doc.data());
    });
    return unsub;
  }, []);
  return (
    <MainLayout>
      <section className="pt-40 pb-24 px-6">
        <div className="max-w-7xl mx-auto">
          <motion.div 
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="text-center max-w-3xl mx-auto mb-24"
          >
            <span className="text-[10px] font-black uppercase tracking-[0.4em] text-blue-600 mb-4 block">{cmsData?.tagline || "The VACS Standard"}</span>
            <h1 className="text-5xl md:text-7xl font-black text-slate-900 tracking-tighter mb-8 leading-[0.9] uppercase italic">
              {cmsData?.title?.split(' ').slice(0, -1).join(' ') || "Trusted,"} <span className="text-blue-600">{cmsData?.title?.split(' ').slice(-1)[0] || "Accountable"}</span> Home Care.
            </h1>
            <p className="text-xl text-slate-500 font-medium leading-relaxed">
              {cmsData?.description || "We bring together vetted Nigerian caregivers and Registered Nurse supervision so older adults and solo-living clients stay safe and comfortable at home."}
            </p>
          </motion.div>

          {/* Mission Grid */}
          <div className="grid md:grid-cols-2 gap-8 mb-32">
            <div className="bg-white p-12 rounded-[3.5rem] border border-slate-200 shadow-sm relative overflow-hidden group">
              <div className="relative z-10">
                <Heart className="text-rose-500 mb-6" size={40} />
                <h3 className="text-3xl font-black text-slate-900 mb-4 tracking-tight italic uppercase">Our Mission</h3>
                <p className="text-slate-500 leading-relaxed font-medium">{cmsData?.missionText || "To give every family peace of mind through warm, non-medical daily assistance guided by Registered Nurses in the comfort of home."}</p>
              </div>
              <div className="absolute top-0 right-0 w-32 h-32 bg-rose-50 rounded-full blur-3xl -mr-16 -mt-16 opacity-50"></div>
            </div>
            <div className="bg-slate-900 p-12 rounded-[3.5rem] text-white shadow-2xl relative overflow-hidden group">
              <div className="relative z-10">
                <ShieldCheck className="text-blue-400 mb-6" size={40} />
                <h3 className="text-3xl font-black text-white mb-4 tracking-tight italic uppercase">Care Integrity</h3>
                <p className="text-slate-400 leading-relaxed font-medium">{cmsData?.integrityText || "Every care log, handover, and wellness reading is timestamped in West Africa Time (WAT) and reviewed by a Registered Nurse Supervisor."}</p>
              </div>
              <div className="absolute bottom-0 right-0 w-32 h-32 bg-blue-500/10 rounded-full blur-3xl -mr-16 -mb-16 opacity-50"></div>
            </div>
          </div>

          {/* Stats */}
          <div className="bg-blue-600 rounded-[4rem] p-12 md:p-24 text-white flex flex-wrap justify-between gap-12 items-center">
             <StatItem value="100%" label="RN Reviewed Logs" />
             <StatItem value="HCA II+" label="Live-In Surge Standard" />
             <StatItem value="24/7" label="RN & Dispatch Support" />
             <StatItem value="7-Day" label="Live-In Rotation Rule" />
          </div>
        </div>
      </section>

      {/* Leadership */}
      <section className="py-24 px-6 bg-white">
         <div className="max-w-7xl mx-auto">
            <h2 className="text-3xl font-black text-slate-900 mb-16 tracking-tight italic uppercase text-center underline decoration-blue-500 decoration-8 underline-offset-12">Care &amp; Operations Leadership</h2>
            <div className="grid md:grid-cols-3 gap-12">
               <LeaderCard initials="CE" name="RN Chidinma Eze" role="Lead RN Supervisor — Owerri" badge="NMCN Verified" />
               <LeaderCard initials="PI" name="Princewill Iwuoha" role="Director of Operations & Governance" badge="Central Oversight" />
               <LeaderCard initials="NN" name="Nkechi Nwankwo" role="Branch Dispatch Coordinator" badge="Scheduling & Rotation" />
            </div>
         </div>
      </section>
    </MainLayout>
  );
}

function StatItem({ value, label }: any) {
  return (
    <div className="flex flex-col">
       <span className="text-5xl md:text-7xl font-black tracking-tighter mb-2 italic">{value}</span>
       <span className="text-[10px] font-black uppercase tracking-[0.4em] opacity-60">{label}</span>
    </div>
  );
}

function LeaderCard({ initials, name, role, badge }: any) {
  return (
    <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-3xl p-8 space-y-4">
       <div className="w-20 h-20 rounded-2xl bg-[#0F4C5C] text-white flex items-center justify-center text-2xl font-bold tracking-tight">
          {initials}
       </div>
       <div>
          <span className="inline-block px-2.5 py-1 rounded-md bg-[#E0F2FE] text-[#0F4C5C] text-xs font-semibold mb-2">
            {badge}
          </span>
          <h4 className="text-xl font-bold text-slate-900 tracking-tight">{name}</h4>
          <p className="text-xs font-semibold text-slate-500 mt-1">{role}</p>
       </div>
    </div>
  );
}
