import React, { useState, useEffect } from "react";
import { Routes, Route, Link } from "react-router-dom";
import DashboardLayout from "../../components/layout/DashboardLayout";
import { 
  Users, 
  ShieldAlert, 
  Activity, 
  ClipboardCheck, 
  MapPin,
  Bell,
  Stethoscope,
  ChevronRight,
  Download,
  ShieldCheck,
  CheckCircle2
} from "lucide-react";
import { auth, db } from "../../lib/firebase";
import { collection, query, where, onSnapshot, updateDoc, doc } from "firebase/firestore";
import AppDownloadCenter from "../../components/dashboard/AppDownloadCenter";
import { Button } from "../../components/ui/Button";
import { cn } from "../../lib/utils";
import SecuritySettings from "../../components/dashboard/SecuritySettings";

function toMs(val: any): number {
  if (!val) return 0;
  if (typeof val === "number") return val;
  if (typeof val === "string") {
    const t = Date.parse(val);
    return isNaN(t) ? 0 : t;
  }
  if (typeof val?.toMillis === "function") return val.toMillis();
  if (typeof val?.seconds === "number") return val.seconds * 1000;
  return 0;
}

export default function RNDashboard({ user, onLogout }: any) {
  const menuItems = [
    { path: "/rn", label: "Patient Oversight", icon: Stethoscope },
    { path: "/rn/downloads", label: "App Gateway", icon: Download },
    { path: "/rn/alerts", label: "Clinical Alerts", icon: Bell },
    { path: "/rn/audit", label: "Protocol Audit", icon: ClipboardCheck },
    { path: "/rn/staff", label: "Staff Performance", icon: Activity },
    { path: "/rn/security", label: "Security Desk", icon: ShieldCheck },
  ];

  return (
    <DashboardLayout user={user} onLogout={onLogout} menuItems={menuItems}>
      <Routes>
        <Route index element={<RNOverview rnUser={user} />} />
        <Route path="downloads" element={<AppDownloadCenter role="rn" />} />
        <Route path="alerts" element={<AlertTracker />} />
        <Route path="audit" element={<ClinicalAudit rnUser={user} />} />
        <Route path="staff" element={<StaffPerformance />} />
        <Route path="security" element={<div className="p-6 md:p-10 max-w-4xl mx-auto"><SecuritySettings currentUserProfile={user} /></div>} />
        <Route path="*" element={<div className="p-12 text-center text-slate-400 font-black uppercase tracking-widest text-[10px]">Clinical Navigation</div>} />
      </Routes>
    </DashboardLayout>
  );
}

function RNOverview({ rnUser }: { rnUser: any }) {
  const [caregivers, setCaregivers] = useState<any[]>([]);
  const [shifts, setShifts] = useState<any[]>([]);
  const [alerts, setAlerts] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  useEffect(() => {
    const cgQ = query(collection(db, "users"), where("role", "==", "CAREGIVER"));
    const unsubCg = onSnapshot(cgQ, (snapshot) => {
      setCaregivers(snapshot.docs.map(d => ({ id: d.id, ...d.data() })));
      setLoading(false);
    }, (error) => {
      console.warn("Caregiver stream restricted:", error.message);
      setLoading(false);
    });

    const unsubShifts = onSnapshot(collection(db, "shifts"), (snapshot) => {
      const list = snapshot.docs.map(d => ({ id: d.id, ...d.data() }));
      list.sort((a: any, b: any) => toMs(b.createdAt || b.startTime) - toMs(a.createdAt || a.startTime));
      setShifts(list);
    }, (error) => {
      console.warn("Shifts stream restricted:", error.message);
    });

    const unsubAlerts = onSnapshot(collection(db, "notifications"), (snapshot) => {
      const list = snapshot.docs.map(d => ({ id: d.id, ...d.data() }));
      list.sort((a: any, b: any) => toMs(b.createdAt) - toMs(a.createdAt));
      setAlerts(list);
    }, (error) => {
      console.warn("Alerts stream restricted:", error.message);
    });

    return () => {
      unsubCg();
      unsubShifts();
      unsubAlerts();
    };
  }, []);

  const showNotice = (msg: string) => {
    setStatusMessage(msg);
    setTimeout(() => setStatusMessage(null), 4000);
  };

  const watchlist = caregivers.filter(
    (c) => (c.compliance_strikes || 0) > 0 && (c.compliance_strikes || 0) < 3
  );
  const openAudits = shifts.filter((s) => !s.rnAudited);
  const activeAlerts = alerts.filter((a) => !a.read && !a.resolved);
  const urgentAlert = activeAlerts.find((a) => a.severity === "CRITICAL" || a.type === "EMERGENCY" || a.type === "PULSE_CLAUSE") || activeAlerts[0];

  const handleSignOffShift = async (shiftId: string) => {
    try {
      await updateDoc(doc(db, "shifts", shiftId), {
        rnAudited: true,
        rnReviewedBy: rnUser?.fullName || auth.currentUser?.email || "RN Supervisor",
        auditedAt: new Date().toISOString()
      });
      showNotice("Visit audit signed off and verified.");
    } catch (error: any) {
      showNotice(`Could not sign off visit: ${error.message}`);
    }
  };

  const handleInterveneAlert = async (alertId: string) => {
    try {
      await updateDoc(doc(db, "notifications", alertId), {
        read: true,
        resolved: true,
        resolvedBy: rnUser?.fullName || auth.currentUser?.email || "RN Supervisor",
        resolvedAt: new Date().toISOString()
      });
      showNotice("Intervention logged and alert marked resolved.");
    } catch (error: any) {
      showNotice(`Could not update alert: ${error.message}`);
    }
  };

  const handleClearComplianceStrike = async (cg: any) => {
    try {
      const nextStrikes = Math.max(0, (cg.compliance_strikes || 1) - 1);
      await updateDoc(doc(db, "users", cg.id), {
        uid: cg.uid || cg.id,
        fullName: cg.fullName || cg.full_name || "Caregiver",
        email: cg.email,
        role: cg.role || "CAREGIVER",
        compliance_strikes: nextStrikes,
        status: "active",
        complianceReviewedAt: new Date().toISOString()
      });
      showNotice(`Protocol review saved for ${cg.fullName || cg.email}.`);
    } catch (error: any) {
      showNotice(`Review update failed: ${error.message}`);
    }
  };

  const avgPerformance = caregivers.length
    ? (caregivers.reduce((sum, c) => sum + Math.max(70, 100 - (c.compliance_strikes || 0) * 10), 0) / caregivers.length).toFixed(1)
    : "98.0";

  return (
    <div className="space-y-8">
       {statusMessage && (
         <div className="px-6 py-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-black uppercase tracking-widest flex items-center justify-between shadow-sm">
           <span>{statusMessage}</span>
           <CheckCircle2 size={16} />
         </div>
       )}

       {/* Hero Oversight Section */}
       <div className="bg-slate-900 border border-slate-800 p-8 md:p-12 rounded-[3.5rem] text-white shadow-2xl relative overflow-hidden">
          <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-10">
            <div>
              <div className="flex items-center gap-2 mb-6">
                 <span className="px-3 py-1 bg-[#C5A069] text-[#0B1D45] text-[10px] font-black rounded-full uppercase tracking-widest shadow-lg shadow-blue-500/20">Clinical Oversight</span>
                 <div className="h-1 w-1 bg-slate-700 rounded-full"></div>
                 <span className="text-slate-400 text-[10px] font-black uppercase tracking-widest">Network Live</span>
              </div>
              <h3 className="text-4xl md:text-5xl font-black mb-4 tracking-tighter italic uppercase underline decoration-[#C5A069]/30 decoration-8 underline-offset-12">Clinical Command Hub</h3>
              <p className="text-slate-400 text-base max-w-md font-medium leading-relaxed">System-wide monitoring for Registered Nurses. Real-time oversight of client care visits and caregiver compliance.</p>
            </div>
            
            <div className="grid grid-cols-2 gap-4">
               <div className="p-8 bg-slate-800/50 backdrop-blur-xl rounded-[2.5rem] border border-slate-700/50 min-w-[160px] text-center">
                  <p className="text-[10px] font-black text-blue-400 uppercase tracking-widest mb-2">Open Audits</p>
                  <p className="text-4xl font-black text-white tracking-tighter">{String(openAudits.length).padStart(2, "0")}</p>
               </div>
               <div className="p-8 bg-slate-800/50 backdrop-blur-xl rounded-[2.5rem] border border-slate-700/50 min-w-[160px] text-center">
                  <p className="text-[10px] font-black text-rose-400 uppercase tracking-widest mb-2">Active Alerts</p>
                  <p className="text-4xl font-black text-white tracking-tighter">{String(activeAlerts.length).padStart(2, "0")}</p>
               </div>
            </div>
          </div>
          <Activity className="absolute top-1/2 right-12 -translate-y-1/2 w-96 h-96 text-white/5 -z-0 pointer-events-none" />
       </div>

       <div className="grid lg:grid-cols-3 gap-10">
          <div className="lg:col-span-2 space-y-10">
             {/* Critical Alerts Block */}
             <div className="bg-white rounded-[3rem] border border-slate-200 shadow-sm flex flex-col overflow-hidden">
                <div className="p-8 border-b border-slate-100 flex justify-between items-center">
                  <h3 className="text-xl font-black text-slate-900 tracking-tight flex items-center italic uppercase">
                    <ShieldAlert className="mr-3 text-rose-500" size={24} /> Urgent Interventions
                  </h3>
                  <Link to="/rn/alerts" className="text-[10px] font-black text-blue-600 uppercase tracking-widest hover:underline flex items-center gap-1 group">
                    View Full Ledger <ChevronRight size={14} className="group-hover:translate-x-0.5 transition-transform" />
                  </Link>
                </div>
                
                <div className="p-8 space-y-6">
                   {urgentAlert ? (
                      <div className="p-8 bg-rose-50 border border-rose-100 rounded-[2rem] relative group transition-all">
                        <div className="flex justify-between items-start mb-6">
                          <div className="flex items-center gap-3">
                             <span className="w-2.5 h-2.5 rounded-full bg-rose-500 animate-ping"></span>
                             <span className="text-[10px] font-black text-rose-600 uppercase tracking-widest">
                               {urgentAlert.type || "Clinical Alert"} • {urgentAlert.severity || "HIGH"}
                             </span>
                          </div>
                          <span className="text-[10px] font-black text-rose-400 uppercase tracking-widest">
                            {urgentAlert.createdAt ? new Date(urgentAlert.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : "Active"}
                          </span>
                        </div>
                        <div className="flex items-start gap-6">
                           <div className="w-16 h-16 bg-white rounded-3xl shadow-xl shadow-rose-200/20 border border-rose-100 flex items-center justify-center text-rose-600 shrink-0">
                              <ShieldAlert size={32} />
                           </div>
                           <div className="flex-1">
                              <p className="text-2xl font-black text-slate-900 tracking-tight italic uppercase">{urgentAlert.title || "Immediate Clinical Review"}</p>
                              <p className="text-sm font-bold text-slate-600 mt-2 leading-relaxed">{urgentAlert.message || urgentAlert.text || "Attention requested on active care visit."}</p>
                              
                              <div className="mt-8 flex flex-wrap gap-3">
                                 <Button onClick={() => handleInterveneAlert(urgentAlert.id)} className="rounded-full px-10 h-14 text-[10px] font-black uppercase tracking-widest shadow-xl shadow-rose-500/20 bg-rose-600 hover:bg-rose-700 border-none">
                                   Resolve Intervention
                                 </Button>
                                 <Link to="/rn/alerts">
                                   <Button variant="outline" className="rounded-full px-10 h-14 text-[10px] font-black uppercase tracking-widest bg-white border-rose-200 text-rose-600">
                                     Open Alert Ledger
                                   </Button>
                                 </Link>
                              </div>
                           </div>
                        </div>
                      </div>
                   ) : (
                      <div className="p-10 text-center bg-emerald-50/50 border border-emerald-100 rounded-[2rem]">
                         <CheckCircle2 size={32} className="text-emerald-600 mx-auto mb-3" />
                         <p className="text-sm font-black text-slate-900 uppercase italic">All Clinical Alerts Resolved</p>
                         <p className="text-xs text-slate-500 font-bold mt-1">No urgent clinical interventions waiting right now.</p>
                      </div>
                   )}
                </div>
             </div>

             {/* Audit List Block */}
             <div className="bg-white rounded-[3rem] border border-slate-200 shadow-sm overflow-hidden">
                <div className="p-8 border-b border-slate-100 flex items-center justify-between">
                   <h3 className="text-xl font-black text-slate-900 tracking-tight flex items-center italic uppercase">
                      <ClipboardCheck className="mr-3 text-blue-500" size={24} /> Pending Visit Audits
                   </h3>
                </div>
                <div className="p-0 overflow-x-auto">
                   <table className="w-full text-left">
                      <thead className="bg-slate-50 text-[10px] text-slate-400 uppercase font-black tracking-widest border-b border-slate-200">
                        <tr>
                           <th className="px-10 py-6">Visit / Client</th>
                           <th className="px-10 py-6">Assigned Staff</th>
                           <th className="px-10 py-6 text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                         {openAudits.length === 0 ? (
                           <tr>
                             <td colSpan={3} className="px-10 py-10 text-center text-xs font-bold uppercase tracking-widest text-slate-400">
                               All scheduled visits have been reviewed.
                             </td>
                           </tr>
                         ) : openAudits.slice(0, 5).map((shift) => (
                            <tr key={shift.id} className="hover:bg-slate-50 transition-colors group">
                               <td className="px-10 py-8">
                                  <p className="text-base font-black text-slate-900 tracking-tight italic uppercase">{shift.clientName || "Client Visit"}</p>
                                  <p className="text-[10px] text-slate-400 uppercase font-black tracking-widest mt-1">
                                    {shift.date || "Scheduled"} • {shift.status || "ASSIGNED"}
                                  </p>
                               </td>
                               <td className="px-10 py-8">
                                  <div className="flex items-center gap-3">
                                     <div className="w-10 h-10 rounded-2xl bg-blue-50 border border-blue-100 flex items-center justify-center text-blue-600 text-[10px] font-black">
                                       {(shift.caregiverName || "C")[0]}
                                     </div>
                                     <span className="text-base font-bold text-slate-800 tracking-tight">{shift.caregiverName || "Assigned Caregiver"}</span>
                                  </div>
                               </td>
                               <td className="px-10 py-8 text-right">
                                  <Button
                                    onClick={() => handleSignOffShift(shift.id)}
                                    variant="ghost"
                                    className="h-12 px-8 rounded-full text-[10px] font-black uppercase tracking-widest border border-slate-200 group-hover:bg-slate-900 group-hover:text-white group-hover:border-slate-900"
                                  >
                                    Sign Off
                                  </Button>
                               </td>
                            </tr>
                         ))}
                      </tbody>
                   </table>
                </div>
                <div className="p-8 bg-slate-50 border-t border-slate-100 text-center">
                   <Link to="/rn/audit">
                      <Button variant="outline" className="rounded-full w-full max-w-[240px] text-[10px] font-black uppercase tracking-widest h-12 bg-white">Full Audit Queue</Button>
                   </Link>
                </div>
             </div>
          </div>

          <div className="space-y-10">
             {/* Staff Performance Metrics Block */}
             <div className="bg-slate-900 border border-slate-800 text-white rounded-[3rem] p-10 shadow-2xl relative overflow-hidden group">
                <div className="relative z-10">
                   <div className="flex items-center justify-between mb-10">
                      <h4 className="text-[10px] font-black text-blue-400 uppercase tracking-[0.4em]">Network Performance</h4>
                      <Activity size={24} className="text-blue-500" />
                   </div>
                   
                   <div className="space-y-8">
                      <PerformanceStat label="Average Compliance" value={`${avgPerformance}%`} color="bg-blue-500" />
                      <PerformanceStat
                        label="Audit Completion"
                        value={shifts.length ? `${Math.round(((shifts.length - openAudits.length) / shifts.length) * 100)}%` : "100%"}
                        color="bg-emerald-500"
                      />
                      <PerformanceStat
                        label="Active Caregivers"
                        value={`${caregivers.length} Staff`}
                        color="bg-amber-500"
                      />
                   </div>

                   <Link to="/rn/staff" className="block mt-12">
                      <Button className="w-full rounded-2xl h-16 bg-blue-600 hover:bg-blue-700 text-[11px] font-black uppercase tracking-[0.15em] border-none shadow-xl shadow-blue-500/20 translate-y-0 active:translate-y-1 transition-all">Staff Performance Matrix</Button>
                   </Link>
                </div>
                <div className="absolute -bottom-24 -right-24 text-white/5 opacity-40 transform rotate-12 group-hover:scale-110 transition-transform duration-1000">
                   <Users size={320} />
                </div>
             </div>

             {/* Compliance Watchlist Widget */}
             <div className="bg-white border border-slate-200 rounded-[3rem] p-10 shadow-sm relative overflow-hidden group">
                <div className="flex items-center justify-between mb-8">
                   <h4 className="text-[10px] font-black text-slate-400 uppercase tracking-[0.4em] flex items-center gap-2">
                      <ShieldAlert size={14} className="text-amber-500" /> Compliance Watchlist
                   </h4>
                   <span className="px-3 py-1 bg-amber-50 text-amber-600 text-[10px] font-black rounded-full uppercase tracking-widest border border-amber-100">
                      {watchlist.length} Flagged
                   </span>
                </div>

                <div className="space-y-4">
                   {loading ? (
                      <div className="p-10 text-center animate-pulse text-[10px] font-black text-slate-300 uppercase italic">Scanning Network...</div>
                   ) : watchlist.length === 0 ? (
                      <div className="p-12 text-center border-2 border-dashed border-slate-50 rounded-[2rem]">
                         <ShieldCheck size={40} className="mx-auto text-slate-100 mb-4" />
                         <p className="text-[10px] font-black text-slate-300 uppercase tracking-widest italic leading-relaxed">
                            All regional caregivers within acceptable <br /> compliance thresholds.
                         </p>
                      </div>
                   ) : (
                      watchlist.map(agent => (
                         <div key={agent.id} className="p-5 bg-slate-50 border border-slate-100 rounded-2xl flex items-center justify-between gap-3 group/item hover:bg-white hover:border-amber-500 hover:shadow-xl transition-all">
                            <div className="flex items-center gap-4 min-w-0">
                               <div className="w-10 h-10 rounded-xl bg-white border border-slate-200 flex items-center justify-center text-slate-400 group-hover/item:text-amber-600 font-bold italic transition-colors shrink-0">
                                  {(agent.fullName || agent.full_name || "C")[0]}
                               </div>
                               <div className="min-w-0">
                                  <p className="text-sm font-black text-slate-900 tracking-tight uppercase italic truncate">{agent.fullName || agent.full_name}</p>
                                  <div className="flex items-center gap-2 mt-0.5">
                                     {[1, 2, 3].map(i => (
                                        <div key={i} className={cn(
                                           "w-2 h-2 rounded-full",
                                           i <= (agent.compliance_strikes || 0) ? "bg-amber-500 shadow-[0_0_5px_rgba(245,158,11,0.5)]" : "bg-slate-200"
                                        )}></div>
                                     ))}
                                     <span className="text-[9px] font-black text-slate-400 uppercase tracking-widest ml-1">{agent.compliance_strikes} Strikes</span>
                                  </div>
                               </div>
                            </div>
                            <Button
                              onClick={() => handleClearComplianceStrike(agent)}
                              variant="ghost"
                              size="sm"
                              className="h-10 px-4 rounded-xl border border-slate-200 text-[9px] font-black uppercase tracking-widest hover:bg-amber-600 hover:text-white hover:border-amber-600 transition-all shrink-0"
                            >
                               Clear Review
                            </Button>
                         </div>
                      ))
                   )}
                </div>
                
                <div className="mt-8 pt-8 border-t border-slate-100 flex items-center gap-3">
                   <div className="w-2 h-2 bg-amber-500 rounded-full animate-pulse"></div>
                   <p className="text-[9px] font-black text-slate-400 uppercase tracking-[0.2em] italic leading-relaxed">
                     Live tracking of caregivers nearing the 3-strike limit.
                   </p>
                </div>
             </div>

             {/* Live Connectivity Tracker */}
             <div className="bg-white border border-slate-200 rounded-[3rem] p-10 shadow-sm relative overflow-hidden">
                <h4 className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-10 flex items-center gap-2">
                   <MapPin size={14} className="text-blue-500" /> Current Fleet Deployment
                </h4>
                <div className="space-y-6 relative z-10">
                   {caregivers.length === 0 ? (
                     <p className="text-xs font-bold text-slate-400">No caregivers registered in this region yet.</p>
                   ) : caregivers.slice(0, 5).map((cg) => {
                      const ongoing = cg.shiftStatus === "ONGOING";
                      const locked = cg.status === "locked_pending_review";
                      const color = locked ? "bg-rose-500" : ongoing ? "bg-emerald-500" : "bg-blue-500";
                      const label = locked ? "Review Needed" : ongoing ? "On Visit" : "Standby";
                      return (
                        <div key={cg.id} className="flex items-center gap-5">
                           <div className="w-12 h-12 rounded-2xl bg-slate-50 flex items-center justify-center relative shadow-sm border border-slate-100">
                              <Users size={20} className="text-slate-400" />
                              <div className={cn("absolute -bottom-1 -right-1 w-3.5 h-3.5 rounded-full border-2 border-white", color)}></div>
                           </div>
                           <div>
                              <p className="text-sm font-black text-slate-900 uppercase tracking-tight">{cg.fullName || cg.email}</p>
                              <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mt-0.5">
                                {label} • {cg.branchId || cg.region || "Primary Branch"}
                              </p>
                           </div>
                        </div>
                      );
                   })}
                </div>
             </div>
          </div>
       </div>
    </div>
  );
}

function PerformanceStat({ label, value, color }: any) {
   return (
      <div>
         <div className="flex justify-between text-[11px] font-black uppercase tracking-widest text-slate-500 mb-3">
            <span>{label}</span>
            <span className="text-white">{value}</span>
         </div>
         <div className="h-2 bg-slate-800 rounded-full overflow-hidden">
            <div className={cn("h-full rounded-full", color)} style={{ width: value.includes('%') ? value : '85%' }}></div>
         </div>
      </div>
   );
}

function ClinicalAudit({ rnUser }: { rnUser: any }) {
   const [shifts, setShifts] = useState<any[]>([]);
   const [feedback, setFeedback] = useState<string | null>(null);

   useEffect(() => {
      const unsub = onSnapshot(collection(db, "shifts"), (snap) => {
         const rows = snap.docs.map(d => ({ id: d.id, ...d.data() }));
         rows.sort((a: any, b: any) => toMs(b.createdAt || b.startTime) - toMs(a.createdAt || a.startTime));
         setShifts(rows);
      }, (err) => console.warn("Audit queue unavailable:", err.message));
      return () => unsub();
   }, []);

   const toggleAudit = async (shift: any) => {
      const next = !shift.rnAudited;
      try {
         await updateDoc(doc(db, "shifts", shift.id), {
            rnAudited: next,
            rnReviewedBy: next ? (rnUser?.fullName || auth.currentUser?.email || "RN Supervisor") : null,
            auditedAt: next ? new Date().toISOString() : null
         });
         setFeedback(next ? `Verified visit for ${shift.clientName || "client"}.` : "Audit status reset.");
         setTimeout(() => setFeedback(null), 3000);
      } catch (err: any) {
         setFeedback(`Error updating visit audit: ${err.message}`);
      }
   };

   const pendingCount = shifts.filter(s => !s.rnAudited).length;

   return (
      <div className="space-y-10">
         {feedback && (
           <div className="px-6 py-4 rounded-2xl bg-blue-50 border border-blue-200 text-blue-800 text-xs font-black uppercase tracking-widest">
             {feedback}
           </div>
         )}
         <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
            <div className="space-y-2">
               <h3 className="text-4xl font-black text-slate-900 tracking-tighter italic uppercase">Clinical Visit Audit</h3>
               <p className="text-slate-400 text-xs font-bold uppercase tracking-[0.2em] flex items-center gap-2">
                  <ShieldAlert size={14} className="text-blue-500" /> Verification for Completed & Scheduled Visits
               </p>
            </div>
            <div className="flex items-center gap-4 p-4 bg-blue-50 rounded-2xl border border-blue-100">
               <div className="text-right">
                  <p className="text-[9px] font-black text-blue-400 uppercase tracking-widest">Awaiting Verification</p>
                  <p className="text-2xl font-black text-blue-600 tracking-tighter">{pendingCount} Visits</p>
               </div>
               <div className="w-10 h-10 bg-blue-600 rounded-xl flex items-center justify-center text-white shadow-lg shadow-blue-500/20">
                  <ClipboardCheck size={20} />
               </div>
            </div>
         </div>

         <div className="grid gap-6">
            {shifts.length === 0 ? (
               <div className="p-16 bg-white rounded-[2.5rem] border border-slate-200 text-center text-xs font-black uppercase tracking-widest text-slate-400">
                  No care visits recorded yet.
               </div>
            ) : shifts.map(shift => {
               const isAudited = !!shift.rnAudited;
               return (
                  <div key={shift.id} className={cn(
                     "p-8 bg-white rounded-[2.5rem] border transition-all relative overflow-hidden group",
                     isAudited ? "border-emerald-200 bg-emerald-50/20" : "border-slate-200 bg-white hover:border-blue-500 hover:shadow-2xl hover:shadow-blue-500/5"
                  )}>
                     <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-8 relative z-10">
                        <div className="flex items-start gap-6">
                           <div className={cn(
                              "w-16 h-16 rounded-3xl flex items-center justify-center transition-colors",
                              isAudited ? "bg-emerald-500 text-white" : "bg-slate-50 text-slate-400 border border-slate-100 group-hover:bg-blue-600 group-hover:text-white"
                           )}>
                              {isAudited ? <ClipboardCheck size={32} /> : <Activity size={32} />}
                           </div>
                           <div>
                              <div className="flex items-center gap-3 mb-1">
                                 <p className="font-black text-slate-900 text-xl tracking-tight italic uppercase">{shift.clientName || "Client Visit"}</p>
                                 <span className="px-2 py-0.5 bg-slate-900 text-white text-[8px] font-black uppercase tracking-widest rounded-full">
                                   {shift.status || "SCHEDULED"}
                                 </span>
                              </div>
                              <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">
                                Caregiver: {shift.caregiverName || "Assigned Staff"} • Date: {shift.date || "Today"}
                              </p>
                              
                              <div className="mt-4 flex flex-wrap gap-4">
                                 <div className="px-3 py-1 bg-white border border-slate-100 rounded-lg flex items-center gap-2">
                                    <span className="text-[9px] font-black text-slate-400 uppercase">Window</span>
                                    <span className="text-[10px] font-black text-slate-900">{shift.startTime || "08:00"} – {shift.endTime || "16:00"}</span>
                                 </div>
                                 <div className="px-3 py-1 bg-white border border-slate-100 rounded-lg flex items-center gap-2">
                                    <span className="text-[9px] font-black text-slate-400 uppercase">Branch</span>
                                    <span className="text-[10px] font-black text-emerald-600 uppercase">{shift.branchId || "Main"}</span>
                                 </div>
                              </div>
                           </div>
                        </div>
                        
                        <div className="flex items-center gap-4">
                           <Button 
                              onClick={() => toggleAudit(shift)}
                              variant={isAudited ? "success" : "primary"}
                              className={cn(
                                 "h-14 px-10 rounded-full text-[10px] font-black uppercase tracking-widest",
                                 isAudited && "bg-emerald-500 hover:bg-emerald-600 border-none"
                              )}
                           >
                              {isAudited ? "Visit Verified" : "Seal & Verify"}
                           </Button>
                        </div>
                     </div>
                  </div>
               );
            })}
         </div>
      </div>
   );
}

function StaffPerformance() {
   const [caregivers, setCaregivers] = useState<any[]>([]);
   const [shifts, setShifts] = useState<any[]>([]);

   useEffect(() => {
      const unsubCg = onSnapshot(query(collection(db, "users"), where("role", "==", "CAREGIVER")), (snap) => {
         setCaregivers(snap.docs.map(d => ({ id: d.id, ...d.data() })));
      }, (err) => console.warn(err.message));
      const unsubSh = onSnapshot(collection(db, "shifts"), (snap) => {
         setShifts(snap.docs.map(d => ({ id: d.id, ...d.data() })));
      }, (err) => console.warn(err.message));
      return () => { unsubCg(); unsubSh(); };
   }, []);

   const exportCsv = () => {
      const header = "Name,Email,Branch,KitStatus,Strikes,Score\n";
      const rows = caregivers.map(c => {
         const score = Math.max(60, 100 - (c.compliance_strikes || 0) * 10);
         return `"${c.fullName || ""}","${c.email || ""}","${c.branchId || ""}","${c.kitStatus || "PENDING"}",${c.compliance_strikes || 0},${score}`;
      }).join("\n");
      const blob = new Blob([header + rows], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "vacs-staff-performance.csv";
      a.click();
      URL.revokeObjectURL(url);
   };

   const verifiedCount = caregivers.filter(c => c.verificationStatus === "VERIFIED").length;
   const avgScore = caregivers.length
      ? (caregivers.reduce((sum, c) => sum + Math.max(60, 100 - (c.compliance_strikes || 0) * 10), 0) / caregivers.length).toFixed(1)
      : "100";

   return (
      <div className="space-y-10">
         <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
            <div className="space-y-2">
               <h3 className="text-4xl font-black text-slate-900 tracking-tighter italic uppercase underline decoration-blue-500/30 decoration-8 underline-offset-12">Staff Performance Metrics</h3>
               <p className="text-slate-400 text-xs font-bold uppercase tracking-[0.2em] flex items-center gap-2">
                  <Activity size={14} className="text-blue-500" /> Caregiver Standing & Shift Completion
               </p>
            </div>
         </div>

         <div className="grid md:grid-cols-3 gap-8">
            <MetricCard label="Compliance Average" value={`${avgScore}%`} trend="Live" accent="blue" />
            <MetricCard label="Verified Caregivers" value={`${verifiedCount}/${caregivers.length}`} trend="Active" accent="emerald" />
            <MetricCard label="Tracked Visits" value={`${shifts.length}`} trend="All Shifts" accent="amber" />
         </div>

         <div className="bg-white rounded-[3.5rem] border border-slate-200 shadow-sm overflow-hidden">
            <div className="p-10 bg-slate-50/50 border-b border-slate-100 flex items-center justify-between">
               <h4 className="text-sm font-black text-slate-900 uppercase tracking-widest flex items-center gap-3 italic">
                  <div className="w-2 h-2 rounded-full bg-blue-500 animate-pulse"></div> Active Staff Ledger
               </h4>
               <Button onClick={exportCsv} className="h-10 px-8 rounded-full text-[10px] font-black uppercase tracking-widest shadow-lg shadow-blue-500/10">Export CSV</Button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left">
                 <thead className="bg-slate-50 text-[10px] text-slate-400 uppercase font-black tracking-widest">
                    <tr>
                       <th className="px-10 py-6">Registered Field Staff</th>
                       <th className="px-10 py-6 text-center">Verification</th>
                       <th className="px-10 py-6">Compliance Score</th>
                       <th className="px-10 py-6 text-right">Status</th>
                    </tr>
                 </thead>
                 <tbody className="divide-y divide-slate-100">
                    {caregivers.length === 0 ? (
                       <tr><td colSpan={4} className="px-10 py-10 text-center text-xs font-bold uppercase tracking-widest text-slate-400">No caregivers found.</td></tr>
                    ) : caregivers.map((s) => {
                       const score = Math.max(60, 100 - (s.compliance_strikes || 0) * 10);
                       const badgeStatus = s.status === "locked_pending_review" ? "REVIEW REQ." : s.verificationStatus === "VERIFIED" ? "CLEARED" : "PENDING";
                       return (
                         <tr key={s.id} className="hover:bg-slate-50 transition-colors">
                            <td className="px-10 py-8">
                               <p className="text-lg font-black text-slate-900 tracking-tight italic uppercase">{s.fullName || s.email}</p>
                               <p className="text-[10px] text-slate-400 font-bold uppercase tracking-widest mt-1">
                                 {s.branchId || "Main Branch"} • {shifts.filter(sh => sh.caregiverId === s.id).length} Visits Assigned
                               </p>
                            </td>
                            <td className="px-10 py-8 text-center">
                               <span className="px-4 py-1.5 bg-slate-900 text-white text-[10px] font-black rounded-full uppercase tracking-widest">
                                 {s.kitStatus || "KIT CHECK"}
                               </span>
                            </td>
                            <td className="px-10 py-8">
                               <div className="flex items-center gap-4">
                                  <div className="flex-1 h-2 bg-slate-100 rounded-full overflow-hidden max-w-[120px]">
                                     <div className={cn("h-full rounded-full", score >= 90 ? "bg-emerald-500" : "bg-blue-500")} style={{ width: `${score}%` }}></div>
                                  </div>
                                  <span className="text-sm font-black text-slate-900 italic">{score}%</span>
                               </div>
                            </td>
                            <td className="px-10 py-8 text-right">
                               <span className={cn(
                                  "text-[9px] font-black uppercase tracking-widest px-4 py-1.5 rounded-full",
                                  badgeStatus === "CLEARED" ? "bg-emerald-50 text-emerald-600" : "bg-amber-50 text-amber-600"
                               )}>{badgeStatus}</span>
                            </td>
                         </tr>
                       );
                    })}
                 </tbody>
              </table>
            </div>
         </div>
      </div>
   );
}

function MetricCard({ label, value, trend, accent }: any) {
   const colors: any = {
      blue: "text-blue-600 bg-blue-50 border-blue-100",
      emerald: "text-emerald-600 bg-emerald-50 border-emerald-100",
      amber: "text-amber-600 bg-amber-50 border-amber-100"
   };
   return (
      <div className="bg-white p-10 rounded-[3rem] border border-slate-100 shadow-sm relative group overflow-hidden transition-all hover:shadow-2xl hover:shadow-slate-200/50">
         <p className="text-[10px] font-black text-slate-400 uppercase tracking-[0.2em] mb-6 group-hover:translate-x-2 transition-transform">{label}</p>
         <div className="flex items-end justify-between">
            <h4 className="text-5xl font-black text-slate-900 tracking-tighter italic">{value}</h4>
            <span className={cn("px-3 py-1 rounded-full text-[9px] font-black uppercase tracking-widest", colors[accent])}>
               {trend}
            </span>
         </div>
      </div>
   );
}

function AlertTracker() {
   const [alerts, setAlerts] = useState<any[]>([]);
   const [statusMsg, setStatusMsg] = useState<string | null>(null);

   useEffect(() => {
      const unsub = onSnapshot(collection(db, "notifications"), (snap) => {
         const list = snap.docs.map(d => ({ id: d.id, ...d.data() }));
         list.sort((a: any, b: any) => toMs(b.createdAt) - toMs(a.createdAt));
         setAlerts(list);
      }, (err) => console.warn(err.message));
      return () => unsub();
   }, []);

   const handleResolve = async (id: string) => {
      try {
         await updateDoc(doc(db, "notifications", id), {
            read: true,
            resolved: true,
            resolvedAt: new Date().toISOString()
         });
         setStatusMsg("Alert marked as resolved.");
         setTimeout(() => setStatusMsg(null), 3000);
      } catch (err: any) {
         setStatusMsg(`Could not resolve alert: ${err.message}`);
      }
   };

   return (
      <div className="space-y-10">
         {statusMsg && (
           <div className="px-6 py-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-black uppercase tracking-widest">
             {statusMsg}
           </div>
         )}
         <div className="flex items-center justify-between">
            <div className="flex items-center gap-6">
               <div className="w-16 h-16 bg-rose-50 text-rose-600 rounded-3xl flex items-center justify-center shadow-xl shadow-rose-200/20">
                  <Bell size={32} />
               </div>
               <div>
                  <h3 className="text-3xl font-black text-slate-900 tracking-tighter italic uppercase underline decoration-rose-500/20 decoration-8 underline-offset-8">Clinical Incident Ledger</h3>
                  <p className="text-slate-400 text-xs font-bold uppercase tracking-widest mt-2">Live log of agency alerts and care interventions.</p>
               </div>
            </div>
         </div>
         <div className="bg-white border border-slate-200 rounded-[3rem] overflow-hidden shadow-sm overflow-x-auto">
            <table className="w-full text-left">
               <thead className="bg-slate-50 border-b border-slate-100 uppercase text-[10px] font-black tracking-widest text-slate-400">
                  <tr>
                     <th className="px-8 py-6">Time</th>
                     <th className="px-8 py-6">Details</th>
                     <th className="px-8 py-6">Severity</th>
                     <th className="px-8 py-6">Category</th>
                     <th className="px-8 py-6 text-right">Status</th>
                  </tr>
               </thead>
               <tbody className="divide-y divide-slate-100">
                  {alerts.length === 0 ? (
                     <tr><td colSpan={5} className="px-8 py-10 text-center text-xs font-bold uppercase tracking-widest text-slate-400">No alerts recorded.</td></tr>
                  ) : alerts.map((a) => (
                     <AlertRow
                       key={a.id}
                       severity={a.severity || (a.type === "EMERGENCY" ? "CRITICAL" : "MEDIUM")}
                       category={a.type || "GENERAL"}
                       status={a.resolved || a.read ? "RESOLVED" : "PENDING"}
                       time={a.createdAt ? new Date(a.createdAt).toLocaleString() : "Recent"}
                       client={a.title || a.clientName || "Care Alert"}
                       message={a.message || a.text}
                       onResolve={!a.resolved && !a.read ? () => handleResolve(a.id) : undefined}
                     />
                  ))}
               </tbody>
            </table>
         </div>
      </div>
   );
}

function AlertRow({ severity, category, status, time, client, message, onResolve }: any) {
   const severityColors: any = {
      CRITICAL: "text-red-600 bg-red-50 border-red-100",
      HIGH: "text-amber-600 bg-amber-50 border-amber-100",
      MEDIUM: "text-blue-600 bg-blue-50 border-blue-100",
   };
   return (
      <tr className="hover:bg-slate-50 transition-colors">
         <td className="px-8 py-6 text-[10px] text-slate-400 font-mono uppercase tracking-widest">{time}</td>
         <td className="px-8 py-6">
            <div className="flex items-center gap-4">
               <div className="w-8 h-8 rounded-xl bg-slate-100 flex items-center justify-center text-[10px] font-black text-slate-600 shrink-0">{(client || "A")[0]}</div>
               <div>
                 <span className="text-base font-black text-slate-900 italic uppercase tracking-tight block">{client}</span>
                 {message && <span className="text-xs text-slate-500 font-medium">{message}</span>}
               </div>
            </div>
         </td>
         <td className="px-8 py-6">
            <span className={cn("px-3 py-1.5 text-[9px] font-black rounded-full uppercase tracking-widest border", severityColors[severity] || severityColors.MEDIUM)}>{severity}</span>
         </td>
         <td className="px-8 py-6 text-[10px] font-black text-slate-500 uppercase tracking-[0.1em]">{category}</td>
         <td className="px-8 py-6 text-right">
            {onResolve ? (
              <Button onClick={onResolve} size="sm" variant="outline" className="h-9 px-4 rounded-full text-[9px] font-black uppercase tracking-widest">
                Resolve
              </Button>
            ) : (
              <span className={cn(
                 "text-[9px] font-black uppercase tracking-widest px-4 py-1.5 rounded-full border",
                 status === "RESOLVED" ? "text-emerald-600 bg-emerald-50 border-emerald-100" : "text-slate-400 bg-slate-50 border-slate-100"
              )}>{status}</span>
            )}
         </td>
      </tr>
   );
}
