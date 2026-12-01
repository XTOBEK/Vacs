import { useState, useEffect } from "react";
import { Link, useLocation } from "react-router-dom";
import { motion, AnimatePresence } from "motion/react";
import { Button } from "../ui/Button";
import { 
  LayoutDashboard, 
  Users, 
  Calendar, 
  ShieldAlert, 
  FileText, 
  CreditCard,
  Settings,
  LogOut,
  GraduationCap,
  Package,
  Heart,
  Edit,
  Bell,
  X,
  ShieldCheck,
  Zap,
  Clock,
  Info
} from "lucide-react";
import { cn } from "../../lib/utils";
import { auth, db } from "../../lib/firebase";
import { collection, query, where, onSnapshot, addDoc, updateDoc, doc } from "firebase/firestore";

import Logo from "../ui/Logo";

const toMs = (val: any): number => {
  if (!val) return 0;
  if (typeof val === "number") return val;
  if (typeof val === "string") {
    const parsed = Date.parse(val);
    return Number.isNaN(parsed) ? 0 : parsed;
  }
  if (typeof val?.seconds === "number") return val.seconds * 1000;
  return 0;
};

export default function DashboardLayout({ user, onLogout, children, menuItems }: any) {
  const location = useLocation();
  const [isNotifOpen, setIsNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState<any[]>([]);
  const [emergencyBanner, setEmergencyBanner] = useState<string | null>(null);
  const [isSidebarExpanded, setIsSidebarExpanded] = useState(true);
  const [isFullscreenMode, setIsFullscreenMode] = useState(false);
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);

  useEffect(() => {
    // Basic auto-collapse logic if path contains 'estate' or 'map'
    if (location.pathname.includes('estate') || location.pathname.includes('map')) {
       setIsFullscreenMode(true);
       setIsSidebarExpanded(false);
    } else {
       setIsFullscreenMode(false);
       setIsSidebarExpanded(true);
    }
  }, [location.pathname]);

  useEffect(() => {
    const uid = auth.currentUser?.uid || user?.uid;
    if (!uid) return;

    const q = query(
      collection(db, "notifications"),
      where("userId", "==", uid)
    );

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const list = snapshot.docs
        .map(d => {
          const data: any = d.data();
          return {
            id: d.id,
            ...data,
            text: data.text || data.message || "",
            title: data.title || data.type || "Clinical Update",
            time: data.time || (data.createdAt ? new Date(toMs(data.createdAt)).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : "Now"),
          };
        })
        .sort((a, b) => toMs(b.createdAt) - toMs(a.createdAt))
        .slice(0, 15);
      setNotifications(list);
    }, (err) => {
      console.warn("Notifications listener:", err.message);
    });

    return () => unsubscribe();
  }, [user?.uid]);

  const handleTriggerEmergency = async () => {
    const uid = auth.currentUser?.uid || user?.uid || "system";
    try {
      await addDoc(collection(db, "notifications"), {
        userId: uid,
        branchId: user?.branchId || "owerri",
        type: "EMERGENCY",
        title: "Urgent Emergency Alert",
        message: `Emergency signal triggered by ${user?.fullName || user?.email || "Staff"} from ${location.pathname}.`,
        text: `Emergency signal triggered by ${user?.fullName || user?.email || "Staff"} from ${location.pathname}.`,
        priority: "CRITICAL",
        read: false,
        createdAt: new Date().toISOString()
      });
      setEmergencyBanner("Emergency alert sent to clinical supervisors and branch coordinators.");
      setTimeout(() => setEmergencyBanner(null), 5000);
    } catch (err) {
      console.warn("Emergency alert error:", err);
      setEmergencyBanner("Emergency team alerted locally. Please call HQ if urgent.");
      setTimeout(() => setEmergencyBanner(null), 5000);
    }
  };

  const handleMarkAllSynchronized = async () => {
    const unread = notifications.filter((n: any) => !n.read);
    try {
      await Promise.all(
        unread.map((n: any) =>
          updateDoc(doc(db, "notifications", n.id), {
            read: true,
            synchronizedAt: new Date().toISOString()
          })
        )
      );
      setNotifications(prev => prev.map(n => ({ ...n, read: true })));
    } catch (err) {
      console.warn("Mark synchronized error:", err);
    }
  };

  const unreadCount = notifications.filter((n: any) => !n.read).length;

  const displayUser = user;
  const isSuper = displayUser?.email === "princewill.iwuoha@gmail.com";

  if (!displayUser) return null;

  return (
    <div className="flex h-screen bg-slate-50 overflow-hidden font-sans">
      {/* Sidebar Navigation */}
      <aside className={cn(
        "fixed md:static inset-y-0 left-0 bg-[#0B1D45] text-white flex flex-col shrink-0 transition-all duration-300 z-50",
        isFullscreenMode ? "hidden" : (isSidebarExpanded ? "w-64 translate-x-0" : "w-16 -translate-x-full md:translate-x-0"),
        isMobileSidebarOpen ? "translate-x-0" : "-translate-x-full md:translate-x-0"
      )}>
        <div className="p-6 border-b border-white/10 flex items-center justify-between">
          <div className="flex items-center space-x-3 overflow-hidden">
            <Logo size="sm" inverted />
            {isSidebarExpanded && (
              <div className="flex flex-col leading-none">
                <span className="text-sm font-black tracking-widest text-[#C5A069] uppercase">VACS</span>
                <span className="text-[8px] font-black tracking-[0.3em] text-slate-500 uppercase">Hub Registry</span>
              </div>
            )}
          </div>
          <button onClick={() => setIsSidebarExpanded(!isSidebarExpanded)} className="hidden md:block p-1 hover:bg-white/10 rounded">
            {isSidebarExpanded ? "«" : "»"}
          </button>
        </div>

        <nav className="flex-1 py-6 px-4 space-y-1 overflow-y-auto">
          {menuItems.map((item: any) => (
            <Link
              key={item.path}
              to={item.path}
              onClick={() => setIsMobileSidebarOpen(false)}
              className={cn(
                "flex items-center gap-3 px-4 py-2.5 rounded-lg text-sm font-medium transition-colors",
                location.pathname === item.path 
                  ? "bg-[#C5A069] text-[#0B1D45] shadow-lg shadow-[#C5A069]/20" 
                  : "text-slate-400 hover:text-white hover:bg-white/5"
              )}
            >
              <item.icon size={18} />
              {isSidebarExpanded && item.label}
            </Link>
          ))}
        </nav>

        <div className="p-4 border-t border-white/10 overflow-hidden">
          <div className="bg-white/5 rounded-xl p-4 border border-white/10">
            <div className="text-[10px] text-slate-500 uppercase font-bold mb-2 tracking-wider">Access: {isSuper ? "ROOT ADMIN" : displayUser.role?.replace('_', ' ')}</div>
            <div className="flex items-center">
              <div className="w-8 h-8 rounded-full bg-[#C5A069] flex items-center justify-center text-[#0B1D45] mr-3 text-xs font-bold font-serif italic">
                {displayUser.full_name?.split(' ').map((n: string) => n[0]).join('') || displayUser.fullName?.split(' ').map((n: string) => n[0]).join('')}
              </div>
              <div className="min-w-0">
                <div className="text-sm font-semibold truncate text-white uppercase italic tracking-tighter">{displayUser.full_name || displayUser.fullName}</div>
                <div className="text-[10px] text-[#C5A069] font-black uppercase tracking-wide italic">{isSuper ? "Super Admin Portal" : "Secure Staff Session"}</div>
              </div>
            </div>
            <Button 
              variant="ghost" 
              className="w-full justify-start text-slate-400 hover:text-white hover:bg-white/10 gap-2 mt-4 px-0 h-auto py-1 text-[9px] font-black uppercase tracking-widest"
              onClick={() => {
                onLogout();
              }}
            >
              <LogOut size={12} className="text-[#C5A069]" />
              Disconnect
            </Button>
          </div>
        </div>
      </aside>

      {/* Main Content Container */}
      <main className="flex-1 flex flex-col overflow-hidden relative">
        <header className="h-16 bg-white border-b border-slate-200 flex items-center justify-between px-4 md:px-8 bg-white/80 backdrop-blur-md sticky top-0 z-10 shrink-0">
          <div className="flex items-center gap-4">
             <button onClick={() => setIsMobileSidebarOpen(!isMobileSidebarOpen)} className="md:hidden p-2">
                <span className="text-2xl">≡</span>
             </button>
            <h2 className="text-lg md:text-xl font-bold text-slate-900 tracking-tight flex items-center gap-3">
              {menuItems.find((m: any) => m.path === location.pathname)?.label || "Overview"}
            </h2>
            <div className="hidden lg:flex items-center gap-3 px-3 py-1 bg-emerald-50 text-emerald-600 rounded-full border border-emerald-100">
               <div className="relative flex h-2 w-2">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
               </div>
               <span className="text-[10px] font-black uppercase tracking-widest leading-none">Protocol Secure</span>
            </div>
          </div>
          <div className="flex items-center space-x-4">
            <button 
              onClick={() => setIsNotifOpen(true)}
              className="relative p-2 text-slate-500 bg-slate-100 rounded-full hover:bg-slate-200 transition-colors"
            >
              <Bell size={18} />
              {unreadCount > 0 && (
                <span className="absolute -top-1 -right-1 w-4 h-4 bg-red-500 text-white text-[10px] flex items-center justify-center rounded-full border-2 border-white font-black animate-bounce">
                  {unreadCount}
                </span>
              )}
            </button>
            <div className="h-8 w-px bg-slate-200 mx-2"></div>
            <Button onClick={handleTriggerEmergency} variant="danger" className="font-bold text-xs uppercase tracking-widest shadow-lg shadow-red-100 h-9">
              🚨 EMERGENCY
            </Button>
          </div>
        </header>

        <div className="flex-1 overflow-y-auto p-8 pb-32 md:pb-8">
           {emergencyBanner && (
             <div className="mb-6 p-4 rounded-2xl bg-rose-600 text-white text-xs font-bold flex items-center justify-between shadow-lg">
               <span>{emergencyBanner}</span>
               <button onClick={() => setEmergencyBanner(null)} className="p-1 hover:bg-white/20 rounded-lg">
                 <X size={14} />
               </button>
             </div>
           )}
           {children}
        </div>

        {/* Mobile Bottom Navigation - Thumb Friendly */}
        <nav className="md:hidden fixed bottom-0 left-0 right-0 h-20 bg-[#0B1D45] border-t border-white/10 flex items-center justify-around px-2 z-[60] safe-area-bottom shadow-[0_-10px_30px_rgba(0,0,0,0.3)]">
           {menuItems.slice(0, 4).map((item: any) => (
              <Link 
                key={item.path}
                to={item.path}
                className={cn(
                  "flex flex-col items-center justify-center gap-1 w-16 h-16 rounded-2xl transition-all",
                  location.pathname === item.path ? "bg-[#C5A069] text-[#0B1D45]" : "text-slate-400"
                )}
              >
                 <item.icon size={20} />
                 <span className="text-[7px] font-black uppercase tracking-tighter truncate w-full text-center">{item.label}</span>
              </Link>
           ))}
           <button 
             onClick={() => setIsMobileSidebarOpen(true)}
             className="flex flex-col items-center justify-center gap-1 w-16 h-16 rounded-2xl text-slate-400"
           >
              <div className="flex flex-col gap-0.5">
                 <div className="w-4 h-0.5 bg-current rounded-full"></div>
                 <div className="w-4 h-0.5 bg-current rounded-full"></div>
                 <div className="w-4 h-0.5 bg-current rounded-full"></div>
              </div>
              <span className="text-[7px] font-black uppercase tracking-tighter truncate w-full text-center">Menu</span>
           </button>
        </nav>

        {/* Side Notification Panel */}
        <AnimatePresence>
          {isNotifOpen && (
            <>
              <motion.div 
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={() => setIsNotifOpen(false)}
                className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-[100]"
              />
              <motion.div 
                initial={{ x: "100%" }}
                animate={{ x: 0 }}
                exit={{ x: "100%" }}
                transition={{ type: "spring", damping: 25, stiffness: 200 }}
                className="fixed right-0 top-0 bottom-0 w-full max-w-sm bg-white shadow-2xl z-[101] flex flex-col border-l border-white/20"
              >
                <div className="p-8 bg-[#0B1D45] text-white flex items-center justify-between">
                  <div>
                    <h3 className="text-xl font-black italic uppercase tracking-tighter">Clinical Notifications</h3>
                    <p className="text-[9px] font-black uppercase tracking-widest text-[#C5A069] mt-1">Real-time Command Feed</p>
                  </div>
                  <button onClick={() => setIsNotifOpen(false)} className="p-2 hover:bg-white/10 rounded-xl transition-colors">
                    <X size={20} className="text-[#C5A069]" />
                  </button>
                </div>

                <div className="flex-1 overflow-y-auto p-6 space-y-4 bg-slate-50">
                  <div className="p-4 bg-white rounded-2xl border border-slate-200 shadow-sm">
                    <div className="flex items-center gap-3 mb-3 text-rose-500">
                      <ShieldAlert size={16} />
                      <span className="text-[10px] font-black uppercase tracking-widest">Protocol Reminder System</span>
                    </div>
                    <p className="text-xs text-slate-600 leading-relaxed font-medium">
                      Ensure you follow the <span className="text-slate-900 font-bold italic">"Clean Hand"</span> logic before any vital diagnostic engagement.
                    </p>
                  </div>

                   <div className="p-4 bg-[#0B1D45] rounded-2xl border border-white/10 shadow-xl group">
                    <div className="flex items-center justify-between mb-4">
                       <h4 className="text-[10px] font-black text-[#C5A069] uppercase tracking-widest">Protocol Signal System</h4>
                       <Zap size={14} className="text-[#C5A069]" />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                       <Button 
                          onClick={() => {
                             const audio = new Audio("https://actions.google.com/sounds/v1/alarms/alarm_clock_ringing_long.ogg");
                             audio.play().catch(() => {});
                          }}
                          className="h-10 text-[8px] font-black uppercase bg-white/10 text-white hover:bg-white/20 border-none px-2"
                       >
                          🚨 Critical Alert
                       </Button>
                       <Button 
                          onClick={() => {
                             const audio = new Audio("https://actions.google.com/sounds/v1/alarms/beep_short.ogg");
                             audio.play().catch(() => {});
                          }}
                          className="h-10 text-[8px] font-black uppercase bg-white/10 text-white hover:bg-white/20 border-none px-2"
                       >
                          🔔 Clinical Ping
                       </Button>
                       <Button 
                          onClick={() => {
                             const audio = new Audio("https://actions.google.com/sounds/v1/alarms/os2_warning_beep.ogg");
                             audio.play().catch(() => {});
                          }}
                          className="h-10 text-[8px] font-black uppercase bg-white/10 text-white hover:bg-white/20 border-none px-2"
                       >
                          ☢️ Security Protocol
                       </Button>
                       <Button 
                          onClick={() => {
                             const audio = new Audio("https://actions.google.com/sounds/v1/alarms/digital_watch_alarm_long.ogg");
                             audio.play().catch(() => {});
                          }}
                          className="h-10 text-[8px] font-black uppercase bg-white/10 text-white hover:bg-white/20 border-none px-2"
                       >
                          ⚡ Vital Response
                       </Button>
                    </div>
                  </div>

                  {notifications.map((n: any) => (
                    <div key={n.id} className={cn("p-6 bg-white rounded-3xl border shadow-sm hover:border-blue-200 transition-all group relative overflow-hidden", n.read ? "border-slate-100 opacity-70" : "border-blue-100")}>
                      <div className="absolute top-0 left-0 w-1 h-full bg-blue-500 opacity-0 group-hover:opacity-100 transition-all"></div>
                      <div className="flex gap-4">
                        <div className={cn("shrink-0 w-10 h-10 rounded-2xl bg-slate-50 flex items-center justify-center transition-colors group-hover:bg-blue-50", n.color || "text-blue-500")}>
                          <Info size={18} />
                        </div>
                        <div className="flex-1">
                          <div className="flex items-center justify-between mb-1">
                            <span className="text-[10px] font-black uppercase tracking-widest text-slate-400 italic">{n.type || "NOTIFICATION"}</span>
                            <span className="text-[9px] font-bold text-slate-300 uppercase">{n.time || "Now"}</span>
                          </div>
                          <h4 className="text-[13px] font-black text-slate-900 tracking-tight mb-1">{n.title}</h4>
                          <p className="text-[11px] text-slate-500 font-medium leading-relaxed underline decoration-slate-100 underline-offset-4">{n.text}</p>
                        </div>
                      </div>
                    </div>
                  ))}
                  
                  {notifications.length === 0 && (
                    <div className="py-20 text-center opacity-30">
                       <Bell size={48} className="mx-auto mb-4 text-slate-300" />
                       <p className="text-xs font-black uppercase tracking-widest text-slate-400">Hub quiet. No active alerts.</p>
                    </div>
                  )}
                </div>

                <div className="p-6 bg-white border-t border-slate-100">
                   <p className="text-[10px] text-slate-400 font-bold uppercase tracking-widest italic text-center mb-4">Certified Clinical Sync Registry</p>
                   <Button onClick={handleMarkAllSynchronized} className="w-full rounded-2xl h-14 text-[10px] font-black uppercase tracking-[0.2em] shadow-xl shadow-blue-500/10">Mark All as Synchronized</Button>
                </div>
              </motion.div>
            </>
          )}
        </AnimatePresence>
      </main>
    </div>
  );
}
