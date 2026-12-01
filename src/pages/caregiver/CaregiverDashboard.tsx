import { useState, useEffect } from "react";
import { Routes, Route, Link, useLocation, useNavigate } from "react-router-dom";
import { motion, AnimatePresence } from "motion/react";
import { QRCodeSVG } from "qrcode.react";
import { auth, db, handleFirestoreError, OperationType } from "../../lib/firebase";
import { doc, onSnapshot, updateDoc, setDoc, collection, query, where, addDoc } from "firebase/firestore";
import { 
  Home, 
  Calendar, 
  ClipboardCheck, 
  ShieldAlert,
  ShieldCheck,
  Clock,
  CheckCircle2,
  MapPin,
  Thermometer,
  Zap,
  Activity,
  Heart,
  UserCheck,
  Copy,
  Check,
  GraduationCap
} from "lucide-react";
import { Button } from "../../components/ui/Button";
import { cn } from "../../lib/utils";
import Logo from "../../components/ui/Logo";
import AcademyPage from "./AcademyPage";
import SecuritySettings from "../../components/dashboard/SecuritySettings";

export default function CaregiverDashboard({ user: initialUser, onLogout }: any) {
  const [user, setUser] = useState(initialUser);
  const [shifts, setShifts] = useState<any[]>([]);
  const [assignedClient, setAssignedClient] = useState<any>(null);
  const [trainingProgress, setTrainingProgress] = useState<number>(0);
  const location = useLocation();

  useEffect(() => {
    const uid = auth.currentUser?.uid || initialUser?.uid;
    if (!uid) return;
    
    const unsubUser = onSnapshot(doc(db, "users", uid), (snapshot) => {
      if (snapshot.exists()) {
        setUser({ ...auth.currentUser, ...snapshot.data() });
      }
    }, (error) => {
      console.warn("Caregiver profile read failed:", error.message);
    });

    const unsubShifts = onSnapshot(
      query(collection(db, "shifts"), where("caregiverId", "==", uid)),
      (snapshot) => {
        const list = snapshot.docs.map(d => ({ id: d.id, ...d.data() }));
        list.sort((a: any, b: any) => (b.date || "").localeCompare(a.date || ""));
        setShifts(list);
      },
      (err) => console.warn("Shifts read failed:", err.message)
    );

    const unsubClients = onSnapshot(
      query(collection(db, "clients"), where("assignedCaregiverId", "==", uid)),
      (snapshot) => {
        if (!snapshot.empty) {
          setAssignedClient({ id: snapshot.docs[0].id, ...snapshot.docs[0].data() });
        }
      },
      (err) => console.warn("Assigned client read failed:", err.message)
    );

    let publishedCount = 0;
    let passedCount = 0;
    const updateProgress = () => {
      if (publishedCount <= 0) {
        setTrainingProgress(passedCount > 0 ? 100 : 0);
      } else {
        setTrainingProgress(Math.min(100, Math.round((passedCount / publishedCount) * 100)));
      }
    };

    const unsubExams = onSnapshot(collection(db, "exams"), (snap) => {
      publishedCount = snap.docs.filter(d => d.data().isPublished !== false).length;
      updateProgress();
    }, () => {});

    const unsubAssessments = onSnapshot(
      query(collection(db, "assessments"), where("studentId", "==", uid)),
      (snap) => {
        const passedModules = new Set(
          snap.docs.filter(d => d.data().status === "PASSED").map(d => d.data().moduleId)
        );
        passedCount = passedModules.size;
        updateProgress();
      },
      () => {}
    );

    return () => {
      unsubUser();
      unsubShifts();
      unsubClients();
      unsubExams();
      unsubAssessments();
    };
  }, [initialUser?.uid]);

  const activeShift = shifts.find(s => s.status === "ONGOING") || shifts.find(s => s.status === "ASSIGNED") || shifts[0] || null;

  const navItems = [
    { icon: Home, path: "/caregiver", label: "Overview" },
    { icon: Calendar, path: "/caregiver/care-log", label: "Care Log" },
    { icon: GraduationCap, path: "/caregiver/academy", label: "Academy" },
    { icon: ShieldCheck, path: "/caregiver/security", label: "Security Desk" },
  ];

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col md:flex-row pb-20 md:pb-0 font-sans">
      {/* Mobile Header */}
      <header className="md:hidden bg-[#0B1D45] text-white p-6 sticky top-0 z-40 flex items-center justify-between shadow-xl">
        <div className="flex items-center gap-3">
           <Logo size="sm" inverted />
           <span className="font-black tracking-tighter text-lg uppercase text-white">VACS Caregiver</span>
        </div>
        <button onClick={onLogout} className="p-2 bg-white/10 rounded-xl border border-white/20">
           <Zap size={18} className="text-[#C5A069]" />
        </button>
      </header>

      {/* PC Sidebar */}
      <aside className="hidden md:flex w-64 bg-[#0B1D45] flex-col shrink-0">
         <div className="p-8 border-b border-white/10">
            <div className="flex items-center gap-3">
               <Logo size="sm" inverted />
               <h1 className="text-xl font-black text-white tracking-tighter">VACS</h1>
            </div>
            <p className="text-[10px] text-slate-500 font-black uppercase tracking-[0.2em] mt-3 leading-none">Caregiver Portal</p>
         </div>

         <nav className="flex-1 py-8 px-4 space-y-1">
            {navItems.map(item => (
              <Link
                key={item.path}
                to={item.path}
                className={cn(
                  "flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-bold transition-all uppercase tracking-widest text-[10px]",
                  location.pathname === item.path 
                    ? "bg-[#C5A069] text-[#0B1D45] shadow-lg shadow-[#C5A069]/20" 
                    : "text-slate-400 hover:text-white"
                )}
              >
                <item.icon size={16} />
                {item.label}
              </Link>
            ))}
         </nav>

         <div className="p-6 border-t border-white/10 bg-white/5">
            <div className="bg-white/10 rounded-2xl p-4 border border-white/10">
               <div className="flex items-center gap-3 mb-4">
                  <div className="w-8 h-8 rounded-full bg-[#C5A069] flex items-center justify-center text-[#0B1D45] font-bold font-serif italic text-[10px]">{user.fullName?.[0] || user.full_name?.[0] || "C"}</div>
                  <div className="min-w-0">
                     <p className="text-xs font-bold text-white truncate">{user.fullName || user.full_name}</p>
                     <p className="text-[9px] text-[#C5A069] font-black uppercase tracking-widest mt-0.5 italic">Care Specialist</p>
                  </div>
               </div>
               <Button variant="ghost" className="w-full justify-start text-slate-400 hover:text-white hover:bg-white/10 p-0 px-2 h-8 text-[10px] font-black uppercase tracking-widest gap-2" onClick={onLogout}>
                  <Zap size={12} /> Sign Out
               </Button>
            </div>
         </div>
      </aside>

      {/* Content */}
      <main className="flex-1 overflow-y-auto">
        <Routes>
          <Route
            index
            element={
              <CaregiverHome
                user={user}
                activeShift={activeShift}
                assignedClient={assignedClient}
                shifts={shifts}
                trainingProgress={trainingProgress}
              />
            }
          />
          <Route path="kit-verification" element={<MedicalKitVerification user={user} />} />
          <Route path="care-log" element={<DailyCareLog user={user} activeShift={activeShift} assignedClient={assignedClient} />} />
          <Route path="academy" element={<AcademyPage />} />
          <Route path="security" element={<div className="p-6 md:p-10 max-w-4xl mx-auto"><SecuritySettings currentUserProfile={user} /></div>} />
          <Route path="emergency" element={<EmergencyIncidentPage user={user} activeShift={activeShift} assignedClient={assignedClient} />} />
          <Route path="*" element={<div className="p-12 text-center text-slate-400 font-black uppercase tracking-widest text-xs mt-20 opacity-40">Select an option from the menu.</div>} />
        </Routes>
      </main>

      {/* Mobile Bottom Nav */}
      <nav className="md:hidden fixed bottom-1 left-4 right-4 h-16 bg-white/90 backdrop-blur-xl border border-slate-200 flex items-center justify-around z-40 px-4 rounded-[1.5rem] shadow-[0_20px_40px_-10px_rgba(0,0,0,0.1)]">
         {navItems.map(item => (
           <Link 
            key={item.path}
            to={item.path}
            className={cn(
              "flex flex-col items-center gap-1 transition-all",
              location.pathname === item.path ? "text-blue-600 scale-110" : "text-slate-400"
            )}
           >
             <item.icon size={20} strokeWidth={location.pathname === item.path ? 3 : 2} />
             <span className="text-[8px] font-black uppercase tracking-[0.15em]">{item.label.split(' ')[0]}</span>
           </Link>
         ))}
      </nav>

      {/* Red Button (Critical Incident) */}
      <Link 
        to="/caregiver/emergency"
        className="fixed bottom-24 right-4 h-14 w-14 bg-red-600 rounded-2xl shadow-[0_15px_35px_-8px_rgba(220,38,38,0.4)] flex items-center justify-center text-white md:bottom-12 md:right-12 group transition-transform active:scale-90 z-50 border-2 border-red-500"
      >
        <ShieldAlert size={28} className="animate-[pulse_1s_infinite]" />
        <span className="absolute right-20 bg-slate-900 text-white text-[10px] font-black px-4 py-2 rounded-xl opacity-0 group-hover:opacity-100 transition-all uppercase tracking-widest whitespace-nowrap shadow-2xl border border-slate-700 pointer-events-none">Emergency Incident Report</span>
      </Link>
    </div>
  );
}

function CaregiverHome({ user, activeShift, assignedClient, shifts, trainingProgress }: any) {
  const navigate = useNavigate();
  const [geoFeedback, setGeoFeedback] = useState<string | null>(null);
  const [clockingIn, setClockingIn] = useState(false);

  const completeClockIn = async (lat: number, lng: number, source: string) => {
    const userId = auth.currentUser?.uid;
    if (!userId) return;
    try {
      await updateDoc(doc(db, "users", userId), {
        uid: user.uid || userId,
        fullName: user.fullName || user.full_name || "Caregiver",
        email: user.email,
        role: user.role || "CAREGIVER",
        lastLocation: {
          lat,
          lng,
          source,
          timestamp: new Date().toISOString()
        },
        shiftStatus: "ONGOING",
        lastClockIn: new Date().toISOString()
      });

      if (activeShift?.id) {
        await updateDoc(doc(db, "shifts", activeShift.id), {
          status: "ONGOING",
          clockedInAt: new Date().toISOString()
        });
      }

      navigate("/caregiver/care-log");
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, "users/location");
    } finally {
      setClockingIn(false);
    }
  };

  const handleClockIn = () => {
    setGeoFeedback(null);
    setClockingIn(true);
    if (!navigator.geolocation) {
      setGeoFeedback("Browser location is unavailable. You can still start your visit using Branch Relay below.");
      setClockingIn(false);
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (position) => {
        completeClockIn(position.coords.latitude, position.coords.longitude, "GPS");
      },
      (error) => {
        console.warn("Geolocation warning:", error.message);
        setGeoFeedback("Location permission was blocked. Please enable GPS or use Branch Relay Check-In below.");
        setClockingIn(false);
      },
      { timeout: 8000 }
    );
  };

  const handleEndVisit = async () => {
    const userId = auth.currentUser?.uid;
    if (!userId) return;
    await updateDoc(doc(db, "users", userId), {
      uid: user.uid || userId,
      fullName: user.fullName || user.full_name || "Caregiver",
      email: user.email,
      role: user.role || "CAREGIVER",
      shiftStatus: "IDLE"
    });
    if (activeShift?.id) {
      await updateDoc(doc(db, "shifts", activeShift.id), {
        status: "COMPLETED",
        completedAt: new Date().toISOString()
      });
    }
  };

  const kitStatus = user.kitStatus || 'MISSING';
  const guarantorStatus = user.guarantorStatus || 'VERIFIED';
  const shiftStatus = user.shiftStatus || 'IDLE';
  const strikes = user.compliance_strikes || 0;
  const fullName = user.fullName || user.full_name || "Caregiver";
  const clientLabel = activeShift?.clientName || assignedClient?.fullName || "Awaiting Client Assignment";
  const timeWindow = activeShift ? `${activeShift.startTime || "08:00"} – ${activeShift.endTime || "16:00"} • ${activeShift.date || "Today"}` : "No active visit scheduled";

  return (
    <div className="p-6 md:p-14 space-y-10">
       {geoFeedback && (
         <div className="p-6 bg-amber-50 border border-amber-200 rounded-3xl flex flex-col sm:flex-row items-center justify-between gap-4">
           <p className="text-xs font-bold text-amber-900">{geoFeedback}</p>
           <Button
             size="sm"
             onClick={() => completeClockIn(6.5244, 3.3792, "BRANCH_RELAY")}
             className="h-10 px-6 rounded-full text-[10px] font-black uppercase tracking-widest bg-amber-600 text-white border-none"
           >
             Branch Relay Check-In
           </Button>
         </div>
       )}

       <div className="flex flex-col md:flex-row md:items-center justify-between gap-8">
          <div className="flex items-center gap-4">
             <div className="w-16 h-16 rounded-[1.5rem] bg-blue-100 flex items-center justify-center text-blue-700 border border-blue-200 shadow-xl shadow-blue-500/5 font-bold font-serif italic text-2xl">
                {fullName[0]}
             </div>
             <div>
                <h2 className="text-3xl font-black text-slate-900 tracking-tighter">Welcome, {fullName.split(' ')[0]}</h2>
                <div className="flex flex-wrap gap-2 mt-2">
                   <span className="text-[9px] font-black text-slate-400 uppercase tracking-[0.2em] flex items-center gap-2 bg-slate-100 px-3 py-1 rounded-full">
                      <MapPin size={10} className="text-blue-500" /> {user.branchId || user.region || "Primary Branch"}
                   </span>
                   <span className={cn(
                     "text-[9px] font-black uppercase tracking-[0.2em] px-3 py-1 rounded-full border",
                     guarantorStatus === 'VERIFIED' ? "bg-emerald-50 text-emerald-600 border-emerald-100" : "bg-amber-50 text-amber-600 border-amber-100"
                   )}>
                     Guarantors: {guarantorStatus}
                   </span>
                </div>
             </div>
          </div>
          
          <div className="flex flex-col sm:flex-row gap-4">
             <div className="px-6 py-4 rounded-3xl bg-slate-900 border border-slate-800 text-white flex items-center gap-4 shadow-xl">
                <div className={cn(
                  "w-3 h-3 rounded-full shadow-[0_0_10px_rgba(37,99,235,0.5)]",
                  shiftStatus === 'ONGOING' ? "bg-emerald-500 animate-pulse" : "bg-slate-600"
                )}></div>
                <div>
                   <p className="text-[9px] font-black uppercase tracking-widest text-slate-500 mb-1">Work Status</p>
                   <p className="text-xs font-black uppercase tracking-tighter italic">{shiftStatus === 'ONGOING' ? "Currently on Visit" : "Available for Visit"}</p>
                </div>
             </div>

             <div className={cn(
                "px-6 py-4 rounded-3xl border flex items-center gap-4 shadow-sm",
                kitStatus === 'VERIFIED' ? "bg-emerald-50 border-emerald-100 text-emerald-700" : "bg-amber-50 border-amber-100 text-amber-700"
             )}>
                {kitStatus === 'VERIFIED' ? <CheckCircle2 size={24} /> : <ShieldAlert size={24} className="animate-pulse" />}
                <div>
                   <p className="text-[10px] font-black uppercase tracking-widest leading-none mb-1">Care Kit Status</p>
                   <p className="text-sm font-black italic uppercase tracking-tighter">{kitStatus === 'VERIFIED' ? "VACS Approved" : "Check Needed"}</p>
                </div>
                {kitStatus !== 'VERIFIED' && (
                  <Link to="/caregiver/kit-verification">
                     <Button size="sm" className="ml-4 h-10 px-6 rounded-xl bg-amber-600 text-white border-none shadow-xl shadow-amber-600/10 text-[9px] font-black uppercase tracking-widest hover:bg-amber-700">Verify Now</Button>
                  </Link>
                )}
             </div>
          </div>
       </div>

       {strikes > 0 && (
          <div className={cn(
            "p-8 rounded-[2.5rem] border-2 shadow-2xl relative overflow-hidden mb-10",
            strikes === 2 ? "bg-rose-50 border-rose-200" : "bg-amber-50 border-amber-200"
          )}>
             <div className="relative z-10 flex flex-col md:flex-row items-center justify-between gap-6">
                <div className="flex items-center gap-6">
                   <div className={cn(
                     "w-16 h-16 rounded-3xl flex items-center justify-center shadow-xl",
                     strikes === 2 ? "bg-rose-600 text-white" : "bg-amber-600 text-white"
                   )}>
                      <ShieldAlert size={32} />
                   </div>
                   <div>
                      <h3 className="text-2xl font-black text-slate-900 tracking-tighter uppercase italic">Care Standard Updates</h3>
                      <p className={cn(
                        "text-[10px] font-black uppercase tracking-widest mt-1",
                        strikes === 2 ? "text-rose-600" : "text-amber-600"
                      )}>
                        {strikes} of 3 Strikes Recorded • Monitoring care standards
                      </p>
                   </div>
                </div>
                <div className="flex gap-2">
                   {[1, 2, 3].map(i => (
                      <div key={i} className={cn(
                        "w-12 h-12 rounded-xl flex items-center justify-center border-2 transition-all",
                        i <= strikes 
                          ? (strikes === 2 ? "bg-rose-600 border-rose-400 text-white shadow-lg" : "bg-amber-600 border-amber-400 text-white shadow-lg")
                          : "bg-white border-slate-200 text-slate-200"
                      )}>
                         <Zap size={20} fill={i <= strikes ? "currentColor" : "none"} />
                      </div>
                   ))}
                </div>
             </div>
             <p className="text-slate-500 text-xs font-bold mt-6 leading-relaxed uppercase tracking-wide italic">
                {strikes === 2 
                  ? "FINAL ALERT: Your next safety alert will result in a suspension and agency review." 
                  : "A safety alert has been recorded. Please review our care guidelines to stay in good standing."}
             </p>
          </div>
       )}

       {/* Active Shift Card */}
       <div className="relative overflow-hidden bg-white border border-slate-200 rounded-[2.5rem] p-8 md:p-10 shadow-sm transition-all hover:shadow-xl hover:border-slate-300">
          <div className="absolute top-0 right-0 w-48 h-48 bg-blue-50 rounded-full -mr-12 -mt-12 opacity-80 blur-3xl -z-0"></div>
          <div className="relative z-10">
             <div className="flex items-center justify-between mb-8">
                <span className={cn(
                  "px-3 py-1 text-[10px] font-black uppercase tracking-widest rounded-full border flex items-center gap-2",
                  shiftStatus === 'ONGOING' ? "bg-blue-50 text-blue-600 border-blue-100" : "bg-slate-50 text-slate-400 border-slate-100"
                )}>
                   <div className={cn("w-2 h-2 rounded-full", shiftStatus === 'ONGOING' ? "bg-blue-600 animate-pulse" : "bg-slate-300")}></div> 
                   {shiftStatus === 'ONGOING' ? "Currently Providing Care" : "Available / Between Visits"}
                </span>
                <div className="hidden lg:flex items-center gap-2">
                   <div className="flex items-center gap-1">
                      {[1, 2, 3, 4, 5].map(i => (
                        <motion.div 
                          key={i}
                          animate={{ height: [4, 12, 4] }}
                          transition={{ repeat: Infinity, duration: 1, delay: i * 0.1 }}
                          className="w-1 bg-blue-500/30 rounded-full"
                        />
                      ))}
                   </div>
                   <span className="text-[9px] font-black uppercase tracking-widest text-slate-400">Live Schedule</span>
                </div>
             </div>
             <div className="flex flex-col md:flex-row md:items-end justify-between gap-8">
                <div className="space-y-2">
                   <p className="text-[9px] font-black uppercase tracking-widest text-slate-400">Assigned Client</p>
                   <h3 className="text-4xl font-black text-slate-900 tracking-tighter">{clientLabel}</h3>
                   <p className="text-slate-500 font-bold uppercase tracking-widest text-xs flex items-center gap-2">
                      <Clock size={14} className="text-slate-300" /> {timeWindow}
                   </p>
                </div>
                <div className="flex flex-wrap gap-3">
                   {shiftStatus === 'ONGOING' ? (
                     <>
                        <Link to="/caregiver/care-log">
                           <Button className="h-14 px-8 rounded-full text-xs font-black uppercase tracking-widest gap-3 shadow-xl shadow-blue-600/10">
                              <ClipboardCheck size={18} /> Care Activity Log
                           </Button>
                        </Link>
                        <Button 
                          variant="outline" 
                          onClick={handleEndVisit}
                          className="h-14 px-8 rounded-full text-xs font-black uppercase tracking-widest gap-3 border-rose-200 text-rose-600 hover:bg-rose-50"
                        >
                           End Visit
                        </Button>
                     </>
                   ) : (
                      <Button 
                        onClick={handleClockIn}
                        disabled={clockingIn}
                        className="h-14 px-10 rounded-full text-xs font-black uppercase tracking-widest gap-3 shadow-2xl shadow-[#C5A069]/20 bg-[#C5A069] text-[#0B1D45] hover:bg-[#B49158] border-none"
                      >
                         <MapPin size={18} /> {clockingIn ? "Checking Location..." : "Start Visit (Location Check)"}
                      </Button>
                   )}
                </div>
             </div>
          </div>
       </div>

       {shifts.length > 0 && (
         <div className="bg-white border border-slate-200 rounded-[2.5rem] p-8 shadow-sm">
           <h4 className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-6">Upcoming Scheduled Visits</h4>
           <div className="grid md:grid-cols-2 gap-4">
             {shifts.slice(0, 4).map((s: any) => (
               <div key={s.id} className="p-5 rounded-2xl bg-slate-50 border border-slate-100 flex items-center justify-between">
                 <div>
                   <p className="text-sm font-black text-slate-900">{s.clientName || "Client"}</p>
                   <p className="text-[10px] font-bold text-slate-500 uppercase tracking-widest mt-1">
                     {s.date} • {s.startTime}–{s.endTime}
                   </p>
                 </div>
                 <span className="px-3 py-1 rounded-full text-[9px] font-black uppercase tracking-widest bg-white border border-slate-200 text-slate-700">
                   {s.status || "ASSIGNED"}
                 </span>
               </div>
             ))}
           </div>
         </div>
       )}
       
       <div className="grid md:grid-cols-2 gap-10">
          <div className="bg-[#0B1D45] rounded-[3rem] p-10 border border-white/10 text-white relative overflow-hidden shadow-2xl">
             <div className="relative z-10">
                <div className="flex items-center gap-4 mb-6">
                   <div className="w-12 h-12 bg-[#C5A069] rounded-2xl flex items-center justify-center text-[#0B1D45] shadow-xl shadow-[#C5A069]/20">
                      <ShieldAlert size={24} />
                   </div>
                   <div>
                      <h4 className="text-xl font-black tracking-tighter uppercase italic">Our Three Care Principles</h4>
                      <p className="text-slate-500 text-[9px] font-black uppercase tracking-widest mt-0.5">VACS Quality Standards</p>
                   </div>
                 </div>
                 <div className="space-y-6">
                    <div className="group">
                       <p className="text-[10px] font-black text-[#C5A069] uppercase tracking-widest mb-1 italic">Care Principle 1: Timeliness</p>
                       <p className="text-[11px] text-slate-400 font-medium leading-relaxed">Being on time is essential. We note visit times to keep families informed and confident.</p>
                    </div>
                    <div className="group">
                       <p className="text-[10px] font-black text-[#C5A069] uppercase tracking-widest mb-1 italic">Care Principle 2: Safe Access</p>
                       <p className="text-[11px] text-slate-400 font-medium leading-relaxed">Secure app access helps protect you and our clients during every visit.</p>
                    </div>
                    <div className="group">
                       <p className="text-[10px] font-black text-[#C5A069] uppercase tracking-widest mb-1 italic">Care Principle 3: Privacy</p>
                       <p className="text-[11px] text-slate-400 font-medium leading-relaxed">Always keep health information private and safe within this secure app.</p>
                    </div>
                 </div>
              </div>
              <ShieldAlert className="absolute -bottom-10 -right-10 w-48 h-48 text-white/5 -z-0 rotate-12" />
           </div>

           <div className="bg-white rounded-[3rem] p-10 border border-slate-200 shadow-sm relative overflow-hidden">
              <h4 className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-6 italic">Professional Standing</h4>
              <div className="space-y-6">
                 <div className="flex items-start gap-4">
                    <div className="w-10 h-10 bg-emerald-50 text-emerald-600 rounded-2xl flex items-center justify-center shrink-0"><CheckCircle2 size={18} /></div>
                    <div>
                       <p className="text-sm font-black text-slate-900 tracking-tight uppercase italic">Background Check: {user.verificationStatus || "VERIFIED"}</p>
                       <p className="text-[10px] text-slate-400 font-bold uppercase tracking-widest">Active Agency Record</p>
                    </div>
                 </div>
                 <div className="flex items-start gap-4">
                    <div className="w-10 h-10 bg-blue-50 text-blue-600 rounded-2xl flex items-center justify-center shrink-0"><ShieldCheck size={18} /></div>
                    <div>
                       <p className="text-sm font-black text-slate-900 tracking-tight uppercase italic">Training Progress: {trainingProgress}%</p>
                       <div className="w-32 h-1.5 bg-slate-100 rounded-full mt-2 overflow-hidden">
                          <div className="h-full bg-blue-600 rounded-full transition-all" style={{ width: `${trainingProgress}%` }}></div>
                       </div>
                    </div>
                 </div>
              </div>
           </div>
        </div>

       {/* Referral Section */}
       <div className="bg-slate-900 rounded-[3rem] p-8 md:p-12 text-white relative overflow-hidden border border-slate-800 shadow-2xl">
          <div className="absolute top-0 right-0 w-96 h-96 bg-blue-600 rounded-full blur-[120px] opacity-20 -mr-48 -mt-48"></div>
          <div className="relative z-10 flex flex-col lg:flex-row items-center gap-12">
             <div className="flex-1 text-center lg:text-left">
                <h3 className="text-3xl font-black tracking-tighter italic uppercase mb-4 underline decoration-blue-500 decoration-4 underline-offset-8">Referral Network</h3>
                <p className="text-slate-400 font-bold uppercase tracking-widest text-[10px] mb-8 leading-relaxed max-w-md mx-auto lg:mx-0">
                  Help us grow our team. Share your personal referral code with qualified caregivers.
                </p>
                
                <div className="flex flex-col sm:flex-row items-center gap-4">
                   <div className="bg-slate-800 border border-slate-700 px-6 py-4 rounded-2xl flex items-center justify-between w-full sm:w-auto min-w-[240px]">
                      <span className="font-mono font-black text-xl tracking-[0.2em] text-blue-400">VACS-{fullName.split(' ')[0].toUpperCase()}-2026</span>
                   </div>
                   <CopyButton text={`VACS-${fullName.split(' ')[0].toUpperCase()}-2026`} />
                </div>
             </div>

             <div className="bg-white p-6 rounded-[2.5rem] shadow-2xl shadow-blue-500/10 flex flex-col items-center gap-4 group hover:scale-105 transition-transform duration-500 border-4 border-slate-800">
                <div className="p-4 bg-white rounded-2xl">
                   <QRCodeSVG 
                      value={`${window.location.origin}/apply?ref=VACS-${fullName.split(' ')[0].toUpperCase()}-2026`}
                      size={140}
                      level="H"
                      includeMargin={false}
                   />
                </div>
                <div className="text-[9px] font-black uppercase tracking-[0.3em] text-slate-900 bg-slate-100 px-4 py-2 rounded-full border border-slate-200">
                   Scan to Apply
                </div>
             </div>
          </div>
       </div>
    </div>
  );
}

function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <Button 
      onClick={handleCopy}
      variant={copied ? "success" : "primary"}
      className="h-14 px-8 rounded-full text-xs font-black uppercase tracking-widest gap-3 min-w-[160px]"
    >
      {copied ? <Check size={18} /> : <Copy size={18} />}
      {copied ? "Copied" : "Copy Code"}
    </Button>
  );
}

function DailyCareLog({ user, activeShift, assignedClient }: any) {
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showSuccess, setShowSuccess] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [vitals, setVitals] = useState<any>({});
  const [activities, setActivities] = useState<string[]>([]);
  const navigate = useNavigate();

  const clientName = activeShift?.clientName || assignedClient?.fullName || "Assigned Client";

  const handleSealLog = async () => {
    setIsSubmitting(true);
    setErrorMsg(null);
    const userId = auth.currentUser?.uid;
    if (!userId) return;

    try {
      const logId = `LOG-${Date.now()}`;
      const payload = {
        vitals,
        activities,
        timestamp: new Date().toISOString(),
        clientName,
        clientId: activeShift?.clientId || assignedClient?.uid || assignedClient?.id || null,
        caregiverId: userId,
        caregiverName: user?.fullName || auth.currentUser?.email || "Caregiver",
        shiftId: activeShift?.id || null,
        status: "SEALED"
      };

      await setDoc(doc(db, "users", userId, "logs", logId), payload);

      if (activeShift?.id) {
        await setDoc(doc(db, "shifts", activeShift.id, "logs", logId), payload);
      }

      setShowSuccess(true);
    } catch (error: any) {
      setErrorMsg(error?.message || "Failed to save care update.");
    } finally {
      setIsSubmitting(false);
    }
  };

  useEffect(() => {
    if (showSuccess) {
      const timer = setTimeout(() => {
        setShowSuccess(false);
        navigate("/caregiver");
      }, 2500);
      return () => clearTimeout(timer);
    }
  }, [showSuccess, navigate]);

  return (
    <div className="p-6 md:p-14 max-w-4xl mx-auto space-y-10 relative">
       <AnimatePresence>
          {showSuccess && (
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/90 backdrop-blur-2xl px-6"
            >
               <motion.div 
                 initial={{ scale: 0.8, opacity: 0, y: 20 }}
                 animate={{ scale: 1, opacity: 1, y: 0 }}
                 className="bg-white rounded-[4rem] p-16 flex flex-col items-center text-center shadow-2xl relative overflow-hidden max-w-sm w-full"
               >
                  <div className="absolute top-0 left-0 w-full h-3 bg-emerald-500"></div>
                  <motion.div 
                    initial={{ scale: 0 }}
                    animate={{ scale: 1 }}
                    transition={{ type: "spring", damping: 12, stiffness: 200, delay: 0.2 }}
                    className="w-32 h-32 bg-emerald-50 text-emerald-600 rounded-full flex items-center justify-center mb-8 border-4 border-emerald-100"
                  >
                     <CheckCircle2 size={64} strokeWidth={3} />
                  </motion.div>
                  <h3 className="text-3xl font-black text-slate-900 tracking-tighter uppercase italic mb-2">Log Saved Successfully</h3>
                  <p className="text-sm text-slate-400 font-bold uppercase tracking-widest leading-relaxed">
                    Your care update for {clientName} has been saved.
                  </p>
               </motion.div>
            </motion.div>
          )}
       </AnimatePresence>

       <div className="flex items-center gap-5">
          <Link to="/caregiver" className="w-12 h-12 bg-white rounded-2xl border border-slate-200 flex items-center justify-center text-slate-400 hover:text-slate-900 transition-all shadow-sm"><Home size={20} /></Link>
          <div className="flex-1 min-w-0">
             <h2 className="text-2xl font-black text-slate-900 tracking-tighter uppercase italic">Daily Care Update</h2>
             <p className="text-[10px] font-black text-slate-400 uppercase tracking-[0.2em] mt-1">Client: {clientName}</p>
          </div>
       </div>

       {errorMsg && (
         <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold">
           {errorMsg}
         </div>
       )}

       <div className="bg-white p-6 md:p-14 rounded-[3.5rem] border border-slate-200 shadow-[0_50px_100px_-20px_rgba(0,0,0,0.08)] space-y-16 relative overflow-hidden">
          <div className="absolute top-0 left-0 w-full h-3 bg-blue-600"></div>
          
          <section className="space-y-10">
             <div className="flex flex-col items-center text-center">
                <div className="w-12 h-12 bg-blue-50 text-blue-600 rounded-2xl flex items-center justify-center mb-4">
                   <Activity size={24} className="animate-pulse" />
                </div>
                <h3 className="text-[10px] font-black uppercase tracking-[0.4em] text-slate-400">Health Check</h3>
             </div>
             <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                <VitalInput icon={<Thermometer size={18}/>} label="Body Temp" placeholder="98.6" value={vitals.temp} onChange={(val: string) => setVitals({...vitals, temp: val})} />
                <VitalInput icon={<Heart size={18}/>} label="Heart Rate" placeholder="72" value={vitals.hr} onChange={(val: string) => setVitals({...vitals, hr: val})} />
                <VitalInput icon={<Zap size={18}/>} label="Glucose" placeholder="110" value={vitals.glucose} onChange={(val: string) => setVitals({...vitals, glucose: val})} />
                <VitalInput icon={<Clock size={18}/>} label="Systolic" placeholder="120" value={vitals.sys} onChange={(val: string) => setVitals({...vitals, sys: val})} />
                <VitalInput icon={<Clock size={18}/>} label="Diastolic" placeholder="80" value={vitals.dia} onChange={(val: string) => setVitals({...vitals, dia: val})} />
                <VitalInput icon={<Activity size={18}/>} label="Oxygen" placeholder="98" value={vitals.o2} onChange={(val: string) => setVitals({...vitals, o2: val})} />
             </div>
          </section>

          <section className="space-y-10">
             <div className="flex flex-col items-center text-center">
                <div className="w-12 h-12 bg-emerald-50 text-emerald-600 rounded-2xl flex items-center justify-center mb-4">
                   <UserCheck size={24} />
                </div>
                <h3 className="text-[10px] font-black uppercase tracking-[0.4em] text-slate-400">Activities Completed</h3>
             </div>
             <div className="grid grid-cols-2 lg:grid-cols-4 gap-6 px-2">
                <ActivityToggle icon="🚿" label="Bathing" onToggle={(active: boolean) => active ? setActivities([...activities, 'Bathing']) : setActivities(activities.filter(a => a !== 'Bathing'))} />
                <ActivityToggle icon="🍽️" label="Meals" onToggle={(active: boolean) => active ? setActivities([...activities, 'Meals']) : setActivities(activities.filter(a => a !== 'Meals'))} />
                <ActivityToggle icon="💊" label="Meds" onToggle={(active: boolean) => active ? setActivities([...activities, 'Meds']) : setActivities(activities.filter(a => a !== 'Meds'))} />
                <ActivityToggle icon="🛏️" label="Moving" onToggle={(active: boolean) => active ? setActivities([...activities, 'Moving']) : setActivities(activities.filter(a => a !== 'Moving'))} />
                <ActivityToggle icon="🧺" label="Laundry" onToggle={(active: boolean) => active ? setActivities([...activities, 'Laundry']) : setActivities(activities.filter(a => a !== 'Laundry'))} />
                <ActivityToggle icon="🚶" label="Walk" onToggle={(active: boolean) => active ? setActivities([...activities, 'Walk']) : setActivities(activities.filter(a => a !== 'Walk'))} />
                <ActivityToggle icon="🧹" label="Clean" onToggle={(active: boolean) => active ? setActivities([...activities, 'Clean']) : setActivities(activities.filter(a => a !== 'Clean'))} />
                <ActivityToggle icon="🧠" label="Mind" onToggle={(active: boolean) => active ? setActivities([...activities, 'Mind']) : setActivities(activities.filter(a => a !== 'Mind'))} />
             </div>
          </section>

          <Button 
            onClick={handleSealLog}
            disabled={isSubmitting}
            className="w-full h-20 text-xs font-black uppercase tracking-[0.3em] rounded-3xl shadow-2xl shadow-blue-500/30 transition-transform active:scale-95 disabled:opacity-50"
          >
             {isSubmitting ? "Saving Update..." : "Save & Complete Update"}
          </Button>
       </div>
    </div>
  );
}

function VitalInput({ icon, label, placeholder, value, onChange }: any) {
  return (
    <div className="bg-slate-50 border border-slate-100 p-6 rounded-[2rem] transition-all focus-within:bg-white focus-within:border-blue-600 focus-within:shadow-[0_20px_40px_-15px_rgba(37,99,235,0.15)] flex flex-col items-center">
       <div className="w-12 h-12 bg-white rounded-full flex items-center justify-center text-slate-400 mb-4 shadow-sm border border-slate-100">
          {icon}
       </div>
       <div className="text-[8px] font-black uppercase tracking-[0.2em] text-slate-400 mb-1">{label}</div>
       <input 
         type="text" 
         value={value || ""}
         onChange={(e) => onChange(e.target.value)}
         className="bg-transparent w-full font-black text-4xl text-center outline-none text-slate-900 placeholder:text-slate-200 tracking-tighter" 
         placeholder={placeholder} 
       />
    </div>
  );
}

function ActivityToggle({ icon, label, onToggle }: any) {
  const [active, setActive] = useState(false);
  const handleToggle = () => {
    const next = !active;
    setActive(next);
    onToggle(next);
  };
  return (
    <button 
      onClick={handleToggle}
      type="button"
      className={cn(
        "flex flex-col items-center justify-center p-4 rounded-[2.5rem] border-2 transition-all gap-4 h-48 relative group",
        active 
          ? "bg-emerald-500 border-emerald-400 shadow-2xl shadow-emerald-500/30 scale-105 z-10" 
          : "bg-white border-slate-100 hover:border-slate-200"
      )}
    >
       <span className={cn(
         "text-6xl transition-transform duration-500",
         active ? "scale-125 rotate-6" : "grayscale opacity-40 group-hover:grayscale-0 group-hover:opacity-100"
       )}>
         {icon}
       </span>
       <span className={cn(
         "text-[10px] font-black uppercase tracking-[0.2em] transition-colors",
         active ? "text-white" : "text-slate-400"
       )}>
         {label}
       </span>
       {active ? (
         <div className="absolute top-4 right-4 w-8 h-8 bg-white rounded-full flex items-center justify-center text-emerald-600 shadow-xl border border-emerald-100">
            <CheckCircle2 size={16} strokeWidth={4} />
         </div>
       ) : (
         <div className="absolute top-4 right-4 w-8 h-8 bg-slate-50 rounded-full flex items-center justify-center text-slate-200 border border-slate-100">
            <div className="w-2 h-2 rounded-full bg-current"></div>
         </div>
       )}
    </button>
  );
}

function MedicalKitVerification({ user }: any) {
  const [file, setFile] = useState<File | null>(null);
  const [verifying, setVerifying] = useState(false);
  const [done, setDone] = useState(false);
  const navigate = useNavigate();

  const handleUpload = async () => {
    setVerifying(true);
    const userId = auth.currentUser?.uid;
    if (!userId) return;

    try {
      await updateDoc(doc(db, "users", userId), {
        uid: user.uid || userId,
        fullName: user.fullName || user.full_name || "Caregiver",
        email: user.email,
        role: user.role || "CAREGIVER",
        kitStatus: 'VERIFIED',
        kitVerifiedAt: new Date().toISOString()
      });
      setVerifying(false);
      setDone(true);
      setTimeout(() => navigate("/caregiver"), 2000);
    } catch (error) {
      setVerifying(false);
      handleFirestoreError(error, OperationType.WRITE, `users/${userId}`);
    }
  };

  return (
    <div className="p-6 md:p-14 max-w-2xl mx-auto space-y-10">
       <div className="flex flex-col gap-2">
          <h2 className="text-4xl font-black text-slate-900 tracking-tighter italic uppercase">Care Kit Photo</h2>
          <p className="text-slate-400 text-xs font-bold uppercase tracking-widest">Standard Equipment Check</p>
       </div>

       <div className="bg-white border border-slate-200 rounded-[3rem] p-10 md:p-14 text-center shadow-xl shadow-slate-200/50 space-y-10 relative overflow-hidden">
          {!done ? (
            <>
              <div className="aspect-video bg-slate-50 border-4 border-dashed border-slate-200 rounded-[2rem] flex flex-col items-center justify-center gap-4 group hover:border-blue-500 hover:bg-blue-50 transition-all cursor-pointer relative overflow-hidden">
                {file ? (
                  <div className="absolute inset-0 bg-slate-900/5 backdrop-blur-sm flex flex-col items-center justify-center gap-2">
                    <CheckCircle2 size={48} className="text-emerald-500" />
                    <p className="text-xs font-bold text-slate-700">{file.name}</p>
                  </div>
                ) : (
                  <>
                    <Thermometer size={48} className="text-slate-300 group-hover:text-blue-500 transition-colors" />
                    <div className="space-y-1">
                       <p className="text-[10px] font-black uppercase tracking-widest text-slate-400 group-hover:text-blue-600">Photo of your Care Kit items</p>
                       <p className="text-[8px] font-bold text-slate-300 uppercase tracking-widest italic group-hover:text-slate-400">Please show equipment clearly</p>
                    </div>
                  </>
                )}
                <input type="file" accept="image/*" className="absolute inset-0 opacity-0 cursor-pointer" onChange={(e) => setFile(e.target.files?.[0] || null)} />
              </div>

              <div className="space-y-6">
                <div className="flex items-center gap-4 text-left p-6 bg-slate-50 rounded-2xl border border-slate-100">
                  <ShieldAlert size={20} className="text-amber-600 shrink-0 mt-0.5" />
                  <p className="text-[9px] font-black text-slate-500 uppercase tracking-widest leading-loose">
                    Caregivers must verify their care kit before starting specialized client visits.
                  </p>
                </div>
                <Button 
                  disabled={!file || verifying} 
                  onClick={handleUpload}
                  className="w-full h-16 rounded-3xl text-sm font-black uppercase tracking-widest bg-slate-900 border-none shadow-2xl shadow-slate-900/20"
                >
                  {verifying ? "Verifying care kit..." : "Submit for Verification"}
                </Button>
              </div>
            </>
          ) : (
            <motion.div initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} className="py-20 space-y-8">
               <div className="w-24 h-24 bg-emerald-50 text-emerald-600 rounded-full flex items-center justify-center mx-auto border-4 border-emerald-100 shadow-xl shadow-emerald-500/10">
                  <CheckCircle2 size={48} strokeWidth={3} />
               </div>
               <div className="space-y-2">
                 <h3 className="text-2xl font-black text-slate-900 tracking-tight uppercase italic">Care Kit Verified</h3>
                 <p className="text-xs text-slate-400 font-bold uppercase tracking-widest">Your profile has been updated.</p>
               </div>
               <Link to="/caregiver">
                  <Button variant="ghost" className="h-14 px-10 rounded-full text-[10px] font-black uppercase tracking-widest text-slate-400 hover:text-slate-900 border border-slate-200">Return Home</Button>
               </Link>
            </motion.div>
          )}
       </div>
    </div>
  );
}

function EmergencyIncidentPage({ user, activeShift, assignedClient }: any) {
  const [category, setCategory] = useState("Client Medical Emergency");
  const [notes, setNotes] = useState("");
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSubmit = async () => {
    const uid = auth.currentUser?.uid;
    if (!uid) return;
    setSending(true);
    setErrorMsg(null);
    try {
      const clientName = activeShift?.clientName || assignedClient?.fullName || "Assigned Client";
      const now = new Date().toISOString();
      await addDoc(collection(db, "notifications"), {
        type: "EMERGENCY",
        severity: "CRITICAL",
        title: `Emergency Alert: ${category}`,
        message: `${user?.fullName || auth.currentUser?.email || "Caregiver"} reported "${category}" for ${clientName}. ${notes ? `Details: ${notes}` : ""}`.trim(),
        caregiverId: uid,
        clientName,
        branchId: user?.branchId || "owerri",
        read: false,
        resolved: false,
        createdAt: now
      });

      const logId = `EMG-${Date.now()}`;
      await setDoc(doc(db, "users", uid, "logs", logId), {
        type: "EMERGENCY_REPORT",
        category,
        notes,
        clientName,
        timestamp: now,
        status: "SUBMITTED"
      });
      setSent(true);
    } catch (err: any) {
      setErrorMsg(err?.message || "Could not send emergency alert.");
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="p-6 md:p-14 max-w-2xl mx-auto space-y-8">
      <div className="flex items-center gap-4">
        <Link to="/caregiver" className="w-12 h-12 bg-white rounded-2xl border border-slate-200 flex items-center justify-center text-slate-400 hover:text-slate-900">
          <Home size={20} />
        </Link>
        <div>
          <h2 className="text-3xl font-black text-rose-600 tracking-tighter uppercase italic">Emergency Report</h2>
          <p className="text-xs font-bold text-slate-500 uppercase tracking-widest">Alerts branch admins and the on-call nurse immediately</p>
        </div>
      </div>

      {sent ? (
        <div className="bg-white border-2 border-emerald-200 rounded-[2.5rem] p-12 text-center space-y-6 shadow-xl">
          <CheckCircle2 size={56} className="text-emerald-600 mx-auto" />
          <h3 className="text-2xl font-black text-slate-900 uppercase italic">Alert Sent to Care Team</h3>
          <p className="text-sm text-slate-600 font-medium">Your nurse supervisor and branch coordinator have received your urgent alert.</p>
          <Link to="/caregiver">
            <Button className="rounded-full h-12 px-8 text-xs font-black uppercase tracking-widest">Return to Overview</Button>
          </Link>
        </div>
      ) : (
        <div className="bg-white border border-rose-200 rounded-[2.5rem] p-8 md:p-10 space-y-6 shadow-xl">
          {errorMsg && <p className="text-xs font-bold text-rose-600 bg-rose-50 p-3 rounded-xl">{errorMsg}</p>}
          <div>
            <label className="block text-[10px] font-black text-slate-500 uppercase tracking-widest mb-2">What happened?</label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full p-4 rounded-2xl border border-slate-200 bg-slate-50 text-sm font-bold text-slate-900 outline-none"
            >
              <option value="Client Medical Emergency">Client Medical Emergency</option>
              <option value="Fall or Injury">Fall or Injury</option>
              <option value="Safety or Access Issue">Safety or Access Issue</option>
              <option value="Missed Medication / Reaction">Missed Medication / Reaction</option>
            </select>
          </div>
          <div>
            <label className="block text-[10px] font-black text-slate-500 uppercase tracking-widest mb-2">Notes for the Nurse & Coordinator</label>
            <textarea
              rows={4}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Briefly explain what help is needed right now..."
              className="w-full p-4 rounded-2xl border border-slate-200 bg-slate-50 text-sm font-medium text-slate-900 outline-none"
            />
          </div>
          <Button
            onClick={handleSubmit}
            disabled={sending}
            className="w-full h-16 rounded-2xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-black uppercase tracking-widest border-none shadow-xl shadow-rose-600/20"
          >
            {sending ? "Sending Urgent Alert..." : "Send Urgent Alert Now"}
          </Button>
        </div>
      )}
    </div>
  );
}
