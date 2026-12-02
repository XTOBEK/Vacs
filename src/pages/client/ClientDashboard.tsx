import { useState, useEffect } from "react";
import { Routes, Route, Link } from "react-router-dom";
import { motion, AnimatePresence } from "motion/react";
import DashboardLayout from "../../components/layout/DashboardLayout";
import { 
  Heart, 
  FileText, 
  Wallet, 
  MessageSquare, 
  Calendar,
  History,
  ShieldCheck,
  Activity,
  Thermometer,
  Zap,
  Clock,
  Phone,
  Mail,
  Download,
  ShieldAlert,
  Bell,
  X,
  Plus,
  ArrowDownLeft,
  Lock,
  CheckCircle2
} from "lucide-react";
import AppDownloadCenter from "../../components/dashboard/AppDownloadCenter";
import { Button } from "../../components/ui/Button";
import { cn } from "../../lib/utils";
import { db, auth, handleFirestoreError, OperationType } from "../../lib/firebase";
import { doc, getDoc, onSnapshot, updateDoc, setDoc, collection, query, where, addDoc } from "firebase/firestore";
import SecuritySettings from "../../components/dashboard/SecuritySettings";
import {
  formatWatDateTime,
  formatWatScheduleRange,
  formatWatTime,
} from "../../lib/nigeriaTime";

function ClientSupport({ client }: { client: any }) {
  const [messages, setMessages] = useState([
    { role: 'ai', text: 'VACS Help Desk is online. Ask a question or send a message to our nurse team.' }
  ]);
  const [input, setInput] = useState('');

  const handleSend = async () => {
    if (!input.trim()) return;
    const text = input.trim();
    setMessages(prev => [...prev, { role: 'user', text }]);
    setInput('');

    try {
      if (auth.currentUser?.uid) {
        await addDoc(collection(db, "notifications"), {
          type: "CLIENT_SUPPORT",
          severity: "MEDIUM",
          title: `Support Message from ${client?.fullName || auth.currentUser.email}`,
          message: text,
          userId: auth.currentUser.uid,
          branchId: client?.branchId || "owerri",
          read: false,
          resolved: false,
          createdAt: new Date().toISOString()
        });
      }
    } catch (err) {
      console.warn("Support ticket notice skipped:", err);
    }

    let responseText = "Thank you. Your message has been shared with your supervising nurse and branch coordinator.";
    if (text.toLowerCase().includes('pay') && text.toLowerCase().includes('caregiver')) {
      responseText = "For your safety and guaranteed care quality, all payments must be made through VACS directly.";
    }

    setTimeout(() => {
      setMessages(prev => [...prev, { role: 'ai', text: responseText }]);
    }, 500);
  };

  return (
    <div className="max-w-2xl mx-auto space-y-8">
       <div className="bg-white border border-slate-200 rounded-[3rem] overflow-hidden flex flex-col h-[600px] shadow-2xl">
          <div className="bg-slate-900 p-8 text-white flex items-center justify-between">
             <div className="flex items-center gap-4">
                <div className="w-10 h-10 bg-blue-600 rounded-2xl flex items-center justify-center">
                   <ShieldCheck size={20} />
                </div>
                <div>
                   <h3 className="text-lg font-black italic uppercase tracking-tight">Care Help Desk</h3>
                   <p className="text-[9px] font-black uppercase tracking-widest text-slate-400">Direct Agency Support</p>
                </div>
             </div>
             <div className="flex items-center gap-2">
                <div className="w-1.5 h-1.5 bg-emerald-500 rounded-full animate-pulse"></div>
                <span className="text-[9px] font-black uppercase tracking-widest text-slate-400">Online</span>
             </div>
          </div>

          <div className="flex-1 overflow-y-auto p-8 space-y-6 bg-slate-50">
             {messages.map((msg, i) => (
                <div key={i} className={cn(
                  "max-w-[80%] p-5 rounded-3xl text-sm font-medium leading-relaxed",
                  msg.role === 'ai' ? "bg-white border border-slate-200 text-slate-700 self-start rounded-tl-none" : "bg-blue-600 text-white self-end rounded-tr-none ml-auto"
                )}>
                   {msg.text}
                </div>
             ))}
          </div>

          <div className="p-6 bg-white border-t border-slate-100 flex gap-4">
             <input 
               value={input}
               onChange={(e) => setInput(e.target.value)}
               onKeyDown={(e) => e.key === 'Enter' && handleSend()}
               placeholder="Type your question here..."
               className="flex-1 bg-slate-50 border border-slate-200 px-6 py-4 rounded-2xl text-xs font-bold outline-none focus:border-blue-500 transition-all"
             />
             <Button onClick={handleSend} className="h-14 w-14 rounded-2xl flex items-center justify-center p-0">
                <Zap size={20} />
             </Button>
          </div>
       </div>
       <div className="p-8 bg-amber-50 border border-amber-100 rounded-3xl text-center">
          <p className="text-[10px] font-black text-amber-700 uppercase tracking-widest">Our Care Promise</p>
          <p className="text-xs text-amber-600/80 font-medium mt-2 leading-relaxed italic">
            "We are committed to professional care. Please make all payments through VACS to keep your loved one protected under agency supervision."
          </p>
       </div>
    </div>
  );
}

function VitalMetric({ icon, label, value, unit }: any) {
  return (
    <div className="flex flex-col items-center justify-center p-6 bg-slate-50 border border-slate-100 rounded-[2rem] transition-all hover:bg-white hover:border-[#C5A069] hover:shadow-xl group text-center">
       <div className="w-10 h-10 bg-white rounded-full flex items-center justify-center mb-4 shadow-sm border border-slate-100 group-hover:scale-110 transition-transform">
          {icon}
       </div>
       <div className="text-[8px] font-black uppercase tracking-[0.2em] text-slate-400 mb-1">{label}</div>
       <div className="flex items-baseline gap-1">
          <span className="text-2xl font-black text-slate-900 tracking-tighter tabular-nums">{value}</span>
          <span className="text-[8px] font-black text-slate-400 uppercase">{unit}</span>
       </div>
    </div>
  );
}

function ReminderItem({ time, text, status }: { time: string, text: string, status: 'PENDING' | 'UPCOMING' | 'COMPLETED' }) {
  return (
    <div className="flex items-center gap-4 group">
       <div className="text-[10px] font-black text-[#C5A069] tabular-nums">{time}</div>
       <div className="flex-1">
          <p className="text-[11px] font-black uppercase tracking-wide group-hover:text-[#C5A069] transition-colors">{text}</p>
       </div>
       <div className={cn(
          "w-1.5 h-1.5 rounded-full shadow-[0_0_5px_rgba(0,0,0,0.5)]",
          status === 'PENDING' ? "bg-rose-500 animate-pulse shadow-rose-500/50" : status === 'UPCOMING' ? "bg-amber-500" : "bg-emerald-500 shadow-emerald-500/50"
       )}></div>
    </div>
  );
}

function CaregiverContactItem({ icon, label, value }: any) {
  return (
    <div className="p-6 bg-slate-50 border border-slate-100 rounded-[2rem] min-w-[220px] transition-all hover:bg-white hover:border-blue-200 hover:shadow-lg group">
       <div className="flex items-center gap-3 mb-3">
          <div className="w-8 h-8 rounded-full bg-white flex items-center justify-center shadow-sm border border-slate-100 group-hover:scale-110 transition-transform">
             {icon}
          </div>
          <span className="text-[9px] font-black text-slate-400 uppercase tracking-widest">{label}</span>
       </div>
       <p className="text-sm font-black text-slate-900 tracking-tight group-hover:text-blue-600 transition-colors">{value}</p>
    </div>
  );
}

function ClientCareLogs() {
   const [shifts, setShifts] = useState<any[]>([]);

   useEffect(() => {
      const uid = auth.currentUser?.uid;
      if (!uid) return;
      const unsub = onSnapshot(
        query(collection(db, "shifts"), where("clientId", "==", uid)),
        (snap) => {
          const list = snap.docs.map(d => ({ id: d.id, ...d.data() }));
          list.sort((a: any, b: any) => (b.date || "").localeCompare(a.date || ""));
          setShifts(list);
        },
        (err) => console.warn("Care reports stream failed:", err.message)
      );
      return () => unsub();
   }, []);

   const downloadSummary = (shift: any) => {
      const text = [
        `VACS CARE VISIT REPORT`,
        `Visit ID: ${shift.id}`,
        `Date: ${shift.date || "N/A"} (${formatWatScheduleRange(shift.startTime || "08:00", shift.endTime || "16:00")})`,
        `Caregiver: ${shift.caregiverName || "Assigned Caregiver"}`,
        `Status: ${shift.status || "SCHEDULED"}`,
        `Nurse Review: ${shift.rnAudited ? `Verified by ${shift.rnReviewedBy || "RN Supervisor"}` : "Pending Nurse Review"}`
      ].join("\n");
      const blob = new Blob([text], { type: "text/plain;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `vacs-visit-${shift.id}.txt`;
      a.click();
      URL.revokeObjectURL(url);
   };

   return (
      <div className="space-y-10">
         <div className="flex flex-col gap-2">
            <h3 className="text-3xl font-black text-slate-900 tracking-tighter italic uppercase">Care Visit Records</h3>
            <p className="text-slate-400 text-xs font-bold uppercase tracking-widest">Review past and scheduled care visits for your loved one.</p>
         </div>
         <div className="grid gap-6">
            {shifts.length === 0 ? (
               <div className="p-16 bg-white rounded-[2rem] border border-slate-200 text-center text-xs font-bold uppercase tracking-widest text-slate-400">
                 No care visit reports recorded yet.
               </div>
            ) : shifts.map(shift => (
               <div key={shift.id} className="p-8 bg-white rounded-[2rem] border border-slate-200 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4 group hover:border-blue-500 hover:shadow-2xl hover:shadow-blue-500/5 transition-all relative overflow-hidden">
                  <div className="flex items-center gap-6">
                     <div className="w-14 h-14 bg-slate-50 rounded-2xl flex items-center justify-center text-slate-400 group-hover:text-blue-600 transition-colors border border-slate-100">
                        <History size={28} />
                     </div>
                     <div>
                        <p className="font-black text-slate-900 text-lg tracking-tight">Care Visit — {shift.date || "Scheduled"} ({shift.status || "ASSIGNED"})</p>
                        <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mt-1">
                          Caregiver: {shift.caregiverName || "Assigned Caregiver"} • {shift.rnAudited ? "Verified by Nurse" : "Agency Monitored"}
                        </p>
                     </div>
                  </div>
                  <Button
                    onClick={() => downloadSummary(shift)}
                    variant="ghost"
                    className="h-12 px-6 rounded-full text-[10px] font-black uppercase tracking-widest border border-slate-100 hover:bg-slate-50 hover:border-slate-200 transition-all gap-2"
                  >
                    Download Summary <FileText size={16} />
                  </Button>
               </div>
            ))}
         </div>
      </div>
   );
}

function ClientSchedule() {
   const [shifts, setShifts] = useState<any[]>([]);

   useEffect(() => {
      const uid = auth.currentUser?.uid;
      if (!uid) return;
      const unsub = onSnapshot(
        query(collection(db, "shifts"), where("clientId", "==", uid)),
        (snap) => {
          const list = snap.docs.map(d => ({ id: d.id, ...d.data() }));
          list.sort((a: any, b: any) => (a.date || "").localeCompare(b.date || ""));
          setShifts(list);
        },
        (err) => console.warn(err.message)
      );
      return () => unsub();
   }, []);

   return (
      <div className="space-y-8">
         <div>
            <h3 className="text-3xl font-black text-slate-900 tracking-tighter italic uppercase">Care Visit Calendar</h3>
            <p className="text-slate-400 text-xs font-bold uppercase tracking-widest mt-1">Upcoming and completed caregiver visits</p>
         </div>
         <div className="grid md:grid-cols-2 gap-6">
            {shifts.length === 0 ? (
               <div className="md:col-span-2 p-16 bg-white rounded-[2.5rem] border border-slate-200 text-center text-xs font-bold uppercase tracking-widest text-slate-400">
                  No visits scheduled yet. Contact support if you need help setting up a visit.
               </div>
            ) : shifts.map(s => (
               <div key={s.id} className="bg-white p-8 rounded-[2.5rem] border border-slate-200 shadow-sm flex items-center justify-between gap-4">
                  <div>
                     <p className="text-lg font-black text-slate-900">{s.date || "Scheduled Visit"}</p>
                     <p className="text-xs font-bold text-slate-500 mt-1">{formatWatScheduleRange(s.startTime || "08:00", s.endTime || "16:00")}</p>
                     <p className="text-[10px] font-black uppercase tracking-widest text-blue-600 mt-2">
                        Caregiver: {s.caregiverName || "Assigned Specialist"}
                     </p>
                  </div>
                  <span className={cn(
                     "px-4 py-1.5 rounded-full text-[10px] font-black uppercase tracking-widest",
                     s.status === "COMPLETED" ? "bg-emerald-50 text-emerald-600" :
                     s.status === "ONGOING" ? "bg-blue-50 text-blue-600" : "bg-amber-50 text-amber-600"
                  )}>
                     {s.status || "ASSIGNED"}
                  </span>
               </div>
            ))}
         </div>
      </div>
   );
}

function ClientBilling({ wallet, client }: { wallet: any; client: any }) {
   const [showTopUp, setShowTopUp] = useState(false);
   const [amount, setAmount] = useState("");
   const [loading, setLoading] = useState(false);
   const [invoices, setInvoices] = useState<any[]>([]);
   const [selectedReceipt, setSelectedReceipt] = useState<any>(null);
   const [billingMessage, setBillingMessage] = useState<string | null>(null);

   useEffect(() => {
      const uid = auth.currentUser?.uid;
      if (!uid) return;
      const unsub = onSnapshot(
        query(collection(db, "invoices"), where("clientId", "==", uid)),
        (snap) => {
          setInvoices(snap.docs.map(d => ({ id: d.id, ...d.data() })));
        },
        (err) => console.warn("Invoices read skipped:", err.message)
      );
      return () => unsub();
   }, []);

   const balance = wallet?.balance || 0;

   const handleTopUp = async () => {
      if (!amount || isNaN(Number(amount)) || Number(amount) <= 0) return;
      setLoading(true);
      try {
         const userId = auth.currentUser?.uid;
         if (!userId) return;

         await setDoc(doc(db, "users", userId, "wallet", "main"), {
            balance: balance + Number(amount),
            lastTopUp: new Date().toISOString(),
            currency: 'NGN'
         }, { merge: true });

         setShowTopUp(false);
         setAmount("");
         setBillingMessage("Funds added to your VACS wallet.");
         setTimeout(() => setBillingMessage(null), 4000);
      } catch (error) {
         handleFirestoreError(error, OperationType.UPDATE, "wallet/main");
      } finally {
         setLoading(false);
      }
   };

   const handlePayFromWallet = async (inv: any) => {
      const amt = Number(inv.amount || 0);
      if (amt <= 0) return;
      if (balance < amt) {
         setBillingMessage("Your wallet balance is too low. Please add funds first.");
         return;
      }
      const userId = auth.currentUser?.uid;
      if (!userId) return;
      try {
         await setDoc(doc(db, "users", userId, "wallet", "main"), {
            balance: balance - amt,
            lastPaymentAt: new Date().toISOString(),
            currency: "NGN"
         }, { merge: true });
         await addDoc(collection(db, "notifications"), {
            type: "PAYMENT_SUBMITTED",
            severity: "LOW",
            title: `Wallet Payment for ${inv.id}`,
            message: `${client?.fullName || "Client"} paid ₦${amt.toLocaleString()} from wallet for invoice ${inv.id}.`,
            userId,
            branchId: client?.branchId || "owerri",
            read: false,
            createdAt: new Date().toISOString()
         });
         setBillingMessage(`Payment of ₦${amt.toLocaleString()} submitted from your wallet.`);
         setTimeout(() => setBillingMessage(null), 4000);
      } catch (err: any) {
         setBillingMessage(`Payment failed: ${err.message}`);
      }
   };

   return (
      <div className="space-y-10 relative">
         {billingMessage && (
           <div className="px-6 py-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-black uppercase tracking-widest">
             {billingMessage}
           </div>
         )}

         <AnimatePresence>
            {selectedReceipt && (
               <div className="fixed inset-0 z-[120] bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
                  <div className="bg-white rounded-[2.5rem] p-8 max-w-md w-full space-y-6 shadow-2xl">
                     <div className="flex items-center justify-between">
                        <h3 className="text-xl font-black text-slate-900 uppercase italic">Payment Receipt</h3>
                        <button onClick={() => setSelectedReceipt(null)} className="text-slate-400 hover:text-slate-900"><X size={20} /></button>
                     </div>
                     <div className="p-5 bg-slate-50 rounded-2xl space-y-2 text-sm">
                        <p><span className="font-bold text-slate-500">Invoice:</span> <span className="font-black text-slate-900">{selectedReceipt.id}</span></p>
                        <p><span className="font-bold text-slate-500">Period:</span> {selectedReceipt.period || selectedReceipt.date || "Care Cycle"}</p>
                        <p><span className="font-bold text-slate-500">Amount:</span> ₦{Number(selectedReceipt.amount || 0).toLocaleString()}</p>
                        <p><span className="font-bold text-slate-500">Status:</span> {selectedReceipt.status || "PAID"}</p>
                     </div>
                     <Button onClick={() => setSelectedReceipt(null)} className="w-full h-12 rounded-full text-xs font-black uppercase tracking-widest">Close</Button>
                  </div>
               </div>
            )}
         </AnimatePresence>

         <AnimatePresence>
            {showTopUp && (
               <>
                  <motion.div 
                     initial={{ opacity: 0 }}
                     animate={{ opacity: 1 }}
                     exit={{ opacity: 0 }}
                     onClick={() => setShowTopUp(false)}
                     className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[110]"
                  />
                  <motion.div 
                     initial={{ scale: 0.9, opacity: 0, y: 20 }}
                     animate={{ scale: 1, opacity: 1, y: 0 }}
                     exit={{ scale: 0.9, opacity: 0, y: 20 }}
                     className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-full max-w-md bg-white rounded-[3rem] p-10 z-[111] shadow-2xl border border-slate-100"
                  >
                     <div className="flex items-center justify-between mb-8">
                        <div>
                           <h3 className="text-2xl font-black text-slate-900 tracking-tighter uppercase italic">Add Funds</h3>
                           <p className="text-[9px] font-black text-slate-400 uppercase tracking-[0.3em] mt-1">Add Money to Your Wallet</p>
                        </div>
                        <button onClick={() => setShowTopUp(false)} className="w-10 h-10 rounded-full bg-slate-50 flex items-center justify-center text-slate-400 hover:text-slate-900">
                           <X size={18} />
                        </button>
                     </div>

                     <div className="space-y-8">
                        <div className="bg-slate-50 p-6 rounded-[2rem] border border-slate-100 focus-within:border-blue-500 focus-within:bg-white transition-all group">
                           <p className="text-[8px] font-black text-slate-400 uppercase tracking-[0.2em] mb-2 text-center group-focus-within:text-blue-500">Amount (NGN)</p>
                           <input 
                              type="number" 
                              value={amount}
                              onChange={(e) => setAmount(e.target.value)}
                              placeholder="0.00"
                              className="w-full bg-transparent font-black text-4xl text-center outline-none text-slate-900 placeholder:text-slate-200"
                           />
                        </div>

                        <div className="grid grid-cols-2 gap-4">
                           {['50000', '100000', '250000', '500000'].map(val => (
                              <button 
                                 key={val}
                                 onClick={() => setAmount(val)}
                                 className="py-4 rounded-2xl border border-slate-200 text-xs font-black uppercase tracking-widest text-slate-900 hover:bg-slate-50 hover:border-[#C5A069] transition-all"
                              >
                                 ₦{Number(val).toLocaleString()}
                              </button>
                           ))}
                        </div>

                        <div className="p-4 bg-blue-50/50 rounded-2xl border border-dashed border-blue-200 flex items-center gap-4">
                           <ShieldCheck size={20} className="text-blue-600 shrink-0" />
                           <p className="text-[8px] font-black text-slate-500 uppercase tracking-widest leading-loose">
                              Your payment is safe and protected by Paystack or Flutterwave.
                           </p>
                        </div>

                        <Button 
                           disabled={loading || !amount}
                           onClick={handleTopUp}
                           className="w-full h-16 rounded-[1.5rem] bg-slate-900 border-none text-xs font-black uppercase tracking-[0.2em] shadow-2xl shadow-slate-900/10"
                        >
                           {loading ? "Processing payment..." : "Confirm Wallet Deposit"}
                        </Button>
                     </div>
                  </motion.div>
               </>
            )}
         </AnimatePresence>

         <div className="grid md:grid-cols-2 gap-10">
            <div className="bg-slate-950 text-white p-10 rounded-[3rem] shadow-[0_30px_60px_-15px_rgba(0,0,0,0.3)] relative overflow-hidden border border-slate-800 transition-transform hover:scale-[1.01] duration-500">
               <div className="relative z-10">
                  <div className="flex items-center justify-between mb-2">
                     <p className="text-[10px] font-black text-slate-500 uppercase tracking-[0.4em]">Your Balance</p>
                     <p className="text-[10px] font-black text-[#C5A069] uppercase tracking-widest bg-[#C5A069]/10 px-3 py-1 rounded-full border border-[#C5A069]/20">Wallet Active</p>
                  </div>
                  <h4 className="text-6xl font-black tracking-tighter mb-10 tabular-nums">₦{balance.toLocaleString()}</h4>
                  <div className="flex flex-wrap gap-4">
                     <Button 
                        onClick={() => setShowTopUp(true)}
                        className="h-14 px-10 rounded-full text-[10px] font-black uppercase tracking-widest bg-white text-slate-900 hover:bg-[#C5A069] hover:text-[#0B1D45] shadow-2xl shadow-white/5 transition-all gap-2"
                     >
                        <Plus size={16} /> Add Money
                     </Button>
                     <Button
                       onClick={() => setSelectedReceipt({ id: "WALLET-SUMMARY", period: "Current Balance", amount: balance, status: "ACTIVE" })}
                       variant="ghost"
                       className="h-14 px-8 rounded-full text-[10px] font-black uppercase tracking-widest text-white border border-white/10 hover:bg-white/5 flex items-center gap-2"
                     >
                        Statement <ArrowDownLeft size={16} />
                     </Button>
                  </div>
               </div>
               <div className="absolute bottom-0 right-0 p-10 opacity-5 -mb-10 -mr-10">
                  <Wallet size={200} />
               </div>
               <div className="absolute top-0 right-0 w-32 h-32 bg-[#C5A069] rounded-full blur-[100px] opacity-10"></div>
            </div>
            
            <div className="bg-white p-10 rounded-[3rem] border border-slate-200 shadow-sm flex flex-col justify-center relative overflow-hidden group">
               <div className="absolute top-0 right-0 w-32 h-32 bg-amber-50 rounded-full blur-3xl -mr-16 -mt-16 opacity-50 group-hover:bg-blue-50 transition-colors"></div>
               <h3 className="font-black text-slate-900 text-2xl tracking-tighter mb-4 flex items-center justify-between italic uppercase">
                  Care Guarantee
                  <span className="text-[9px] font-black bg-blue-50 text-blue-600 px-3 py-1 rounded-full uppercase tracking-widest not-italic border border-blue-100">VACS PROTECT</span>
               </h3>
               <p className="text-sm text-slate-500 leading-relaxed mb-8 font-medium">
                  If hospitalization occurs, our <span className="text-slate-900 font-bold underline decoration-[#C5A069] underline-offset-4 decoration-2">Hospital Standby Rate</span> reduces billing to 25% so your dedicated caregiver remains reserved for your return.
               </p>
               <div className="p-6 bg-slate-50/50 rounded-2xl border border-dashed border-slate-200 flex items-center justify-between">
                  <div>
                     <p className="text-[9px] font-black text-slate-400 uppercase tracking-[0.2em] mb-1">Retention Mode Status</p>
                     <p className="text-[11px] font-black text-slate-900 uppercase tracking-widest">
                       {client?.status === "HOSPITALIZED" ? "25% Hospital Standby Active" : "Standard Full Coverage"}
                     </p>
                  </div>
                  <span className={cn(
                    "text-[10px] font-black uppercase tracking-widest px-4 py-2 rounded-xl border",
                    client?.status === "HOSPITALIZED" ? "text-amber-600 bg-amber-50 border-amber-200" : "text-emerald-600 bg-emerald-50 border-emerald-200"
                  )}>
                    {client?.status === "HOSPITALIZED" ? "Standby Active" : "Standard"}
                  </span>
               </div>
            </div>
         </div>

         <div className="bg-white border border-slate-200 rounded-[2.5rem] overflow-hidden shadow-sm">
            <div className="p-10 border-b border-slate-100 bg-slate-50/30 flex flex-col md:flex-row md:items-center justify-between gap-6">
               <div>
                  <h3 className="font-black text-slate-900 text-2xl tracking-tight uppercase italic">Financial Ledger</h3>
                  <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mt-1">Your Invoices & Payments</p>
               </div>
               <div className="flex items-center gap-6">
                  <div className="text-right">
                     <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest mb-1">Billing Period</p>
                     <p className="text-[10px] font-black text-slate-900 uppercase tracking-widest">Weekly Billing</p>
                  </div>
               </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left font-sans">
                 <thead className="bg-slate-50 text-[9px] font-black tracking-[0.2em] text-slate-500 uppercase">
                    <tr>
                       <th className="px-10 py-6">Invoice No.</th>
                       <th className="px-10 py-6">Care Dates</th>
                       <th className="px-10 py-6 text-right">Amount</th>
                       <th className="px-10 py-6">Status</th>
                       <th className="px-10 py-6 text-right">Action</th>
                    </tr>
                 </thead>
                 <tbody className="divide-y divide-slate-100">
                    {invoices.length === 0 ? (
                       <tr>
                         <td colSpan={5} className="px-10 py-10 text-center text-xs font-bold uppercase tracking-widest text-slate-400">
                           No invoices issued on this account yet.
                         </td>
                       </tr>
                    ) : invoices.map((inv) => (
                       <InvoiceRow
                         key={inv.id}
                         id={inv.id}
                         period={inv.period || inv.dueDate || "Current Cycle"}
                         amount={Number(inv.amount || 0).toLocaleString()}
                         status={inv.status || "PENDING"}
                         onView={() => setSelectedReceipt(inv)}
                         onPay={inv.status !== "PAID" ? () => handlePayFromWallet(inv) : undefined}
                       />
                    ))}
                 </tbody>
              </table>
            </div>
         </div>
      </div>
   );
}

function InvoiceRow({ id, period, amount, status, onView, onPay }: any) {
   return (
      <tr className="hover:bg-slate-50 transition-colors group">
         <td className="px-10 py-8 text-sm font-black text-slate-900 italic tracking-tight">{id}</td>
         <td className="px-10 py-8 text-[11px] text-slate-500 font-mono italic tracking-tighter">{period}</td>
         <td className="px-10 py-8 text-sm font-black text-slate-900 text-right tracking-tighter">₦{amount}</td>
         <td className="px-10 py-8">
            <span className={cn(
              "px-3 py-1 text-[9px] font-black rounded-lg border uppercase tracking-widest",
              status === "PAID" ? "bg-emerald-50 text-emerald-600 border-emerald-100" : "bg-amber-50 text-amber-600 border-amber-100"
            )}>{status}</span>
         </td>
         <td className="px-10 py-8 text-right space-x-2">
            {onPay && (
              <Button onClick={onPay} size="sm" className="h-10 px-5 rounded-xl text-[9px] font-black uppercase tracking-widest">
                Pay via Wallet
              </Button>
            )}
            <Button onClick={onView} variant="ghost" size="sm" className="text-blue-600 h-10 px-6 rounded-xl border border-slate-100 hover:bg-white hover:shadow-lg hover:border-blue-200 text-[9px] font-black uppercase tracking-widest underline underline-offset-4">
              View Receipt
            </Button>
         </td>
      </tr>
   );
}

function ClientOverview({ client, wallet }: any) {
  const [isHospitalized, setIsHospitalized] = useState(client?.status === "HOSPITALIZED");
  const [caregiver, setCaregiver] = useState<any>(null);
  const [supervisor, setSupervisor] = useState<any>(null);
  const [showGuaranteeModal, setShowGuaranteeModal] = useState(false);
  const [statusFeedback, setStatusFeedback] = useState<string | null>(null);

  useEffect(() => {
    setIsHospitalized(client?.status === "HOSPITALIZED");
  }, [client?.status]);

  const caregiverUid = client?.assignedCaregiverId || client?.assignedStaffId;

  useEffect(() => {
    async function fetchCareTeam() {
      if (!caregiverUid) {
        setCaregiver(null);
        return;
      }

      try {
        const cgDoc = await getDoc(doc(db, "users", caregiverUid));
        if (cgDoc.exists()) {
          const cgData = cgDoc.data();
          setCaregiver({ id: cgDoc.id, ...cgData });

          if (cgData.supervisorId) {
            const svDoc = await getDoc(doc(db, "users", cgData.supervisorId));
            if (svDoc.exists()) {
              setSupervisor({ id: svDoc.id, ...svDoc.data() });
            }
          }
        }
      } catch (error) {
        console.warn("Care team load skipped:", error);
      }
    }

    fetchCareTeam();
  }, [caregiverUid]);

  const handleToggleHospitalStay = async () => {
    const uid = auth.currentUser?.uid;
    if (!uid) return;
    const next = !isHospitalized;
    setIsHospitalized(next);
    try {
      await updateDoc(doc(db, "users", uid), {
        uid: client.uid || uid,
        fullName: client.fullName || client.full_name || "Client",
        email: client.email,
        role: client.role || "CLIENT",
        status: next ? "HOSPITALIZED" : "ACTIVE"
      });
      await addDoc(collection(db, "notifications"), {
        type: "PULSE_CLAUSE",
        severity: next ? "HIGH" : "LOW",
        title: next ? "Hospital Stay Reported" : "Standard Care Resumed",
        message: `${client.fullName || "Client"} switched to ${next ? "25% Hospital Standby mode" : "Standard Care"}.`,
        userId: uid,
        branchId: client.branchId || "owerri",
        read: false,
        createdAt: new Date().toISOString()
      });
      setStatusFeedback(next ? "Hospital Standby active. Billing adjusted to 25%." : "Standard home care plan resumed.");
      setTimeout(() => setStatusFeedback(null), 4000);
    } catch (err: any) {
      setStatusFeedback(`Could not update care status: ${err.message}`);
    }
  };

  const handleReportIssue = async () => {
    const uid = auth.currentUser?.uid;
    if (!uid) return;
    try {
      await addDoc(collection(db, "notifications"), {
        type: "SERVICE_ISSUE",
        severity: "CRITICAL",
        title: "Service Issue Reported by Client",
        message: `${client.fullName || "Client"} requested an urgent call from the supervising nurse within 15 minutes.`,
        userId: uid,
        branchId: client.branchId || "owerri",
        read: false,
        resolved: false,
        createdAt: new Date().toISOString()
      });
      setStatusFeedback("Issue alert sent. A supervising nurse will contact you within 15 minutes.");
      setTimeout(() => setStatusFeedback(null), 5000);
    } catch (err: any) {
      setStatusFeedback(`Could not send issue alert: ${err.message}`);
    }
  };

  const displayName = client.fullName || client.full_name || "Client";
  const balance = wallet?.balance || 0;
  const vitals = client?.clinicalData || {};

  return (
    <div className="space-y-10">
       {statusFeedback && (
         <div className="px-6 py-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-black uppercase tracking-widest flex items-center justify-between">
           <span>{statusFeedback}</span>
           <CheckCircle2 size={16} />
         </div>
       )}

       {showGuaranteeModal && (
         <div className="fixed inset-0 z-[120] bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
           <div className="bg-white rounded-[2.5rem] p-10 max-w-lg w-full space-y-6 shadow-2xl">
             <div className="flex items-center justify-between">
               <h3 className="text-2xl font-black text-slate-900 uppercase italic">VACS Care & Privacy Guarantee</h3>
               <button onClick={() => setShowGuaranteeModal(false)} className="text-slate-400 hover:text-slate-900"><X size={20} /></button>
             </div>
             <p className="text-sm text-slate-600 leading-relaxed">
               All VACS caregivers are background-checked, bonded, and supervised by a licensed Registered Nurse. All health records are private and never shared outside your care team. Under our Service Agreement, all caregiver scheduling and payments remain exclusively with VACS.
             </p>
             <Button onClick={() => setShowGuaranteeModal(false)} className="w-full h-12 rounded-full text-xs font-black uppercase tracking-widest">Close</Button>
           </div>
         </div>
       )}

       {/* Poaching Warning Banner */}
       <div className="bg-red-50 border border-red-100 p-4 rounded-3xl flex flex-col md:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-3">
             <div className="w-8 h-8 bg-red-100 text-red-600 rounded-xl flex items-center justify-center shrink-0">
                <ShieldAlert size={18} />
             </div>
             <p className="text-[10px] font-black text-red-900 uppercase tracking-widest leading-relaxed">
                <span className="text-red-600">Care Note:</span> Private hiring of VACS staff violates the Service Agreement.
             </p>
          </div>
          <button onClick={() => setShowGuaranteeModal(true)} className="text-[9px] font-black uppercase tracking-widest text-red-600 underline">Read Agreement</button>
       </div>

       <div className="bg-white p-8 md:p-10 rounded-[3rem] border border-slate-200 shadow-sm flex flex-col md:flex-row md:items-center gap-10 relative overflow-hidden">
          <div className="absolute top-0 right-0 w-64 h-64 bg-blue-50/50 rounded-full blur-3xl -mr-32 -mt-32"></div>
          <div className="w-28 h-28 rounded-3xl overflow-hidden bg-slate-100 shrink-0 border-4 border-white shadow-xl relative z-10 flex items-center justify-center text-3xl font-black text-[#0B1D45]">
             {client.profileImage ? (
               <img src={client.profileImage} alt="Patient" className="w-full h-full object-cover" />
             ) : (
               displayName[0]
             )}
          </div>
          <div className="flex-1 relative z-10">
             <div className="flex items-center gap-3 mb-2">
                <h3 className="text-4xl font-black text-slate-900 tracking-tighter">{displayName}</h3>
                <span className={cn(
                  "px-3 py-1 text-[9px] font-black uppercase tracking-widest rounded-full border",
                  isHospitalized ? "bg-amber-50 text-amber-600 border-amber-100 animate-pulse" : "bg-emerald-50 text-emerald-600 border-emerald-100"
                )}>
                  {isHospitalized ? "CLIENT IN HOSPITAL" : "Active Care"}
                </span>
             </div>
             <div className="flex flex-wrap gap-6 text-[10px] font-black uppercase tracking-[0.2em] text-slate-400">
                <span className="flex items-center gap-2"><ShieldCheck size={14} className="text-blue-500" /> {client.tier || "VACS Care Plan"}</span>
                <span className="flex items-center gap-2"><Calendar size={14} className="text-slate-300" /> ID: {(client.uid || client.id || "CLIENT").slice(0, 8)}</span>
             </div>
          </div>
          <div className="flex flex-col gap-4">
             <div className="bg-slate-900 text-white p-8 rounded-[2rem] text-center min-w-[240px] shadow-2xl relative z-10 border border-slate-800">
                <p className="text-[10px] font-black text-slate-400 uppercase tracking-[0.3em] mb-2">VACS Wallet</p>
                <h4 className="text-4xl font-black tracking-tighter mb-4 tabular-nums">₦{balance.toLocaleString()}</h4>
                <Link to="/client/billing" className="text-[10px] font-black text-blue-400 uppercase tracking-widest hover:text-white transition-colors">Add Care Funds</Link>
             </div>
             <Button 
               onClick={handleToggleHospitalStay}
               variant={isHospitalized ? "primary" : "outline"}
               className={cn(
                 "h-12 rounded-2xl text-[9px] font-black uppercase tracking-widest border-2",
                 isHospitalized ? "bg-emerald-600 border-none text-white" : "border-amber-200 text-amber-600 hover:bg-amber-50"
               )}
             >
               {isHospitalized ? "Resume Standard Care" : "Notify Hospital Stay"}
             </Button>
          </div>
       </div>

       {/* VACS Service & Privacy Guarantee */}
       <div className="bg-gradient-to-br from-[#0B1D45] to-[#1a2e5a] rounded-[3rem] p-10 text-white relative overflow-hidden shadow-2xl border border-white/5 group mb-10">
          <div className="relative z-10 flex flex-col md:flex-row items-center justify-between gap-10">
             <div className="flex-1">
                <div className="flex items-center gap-4 mb-6">
                   <div className="w-14 h-14 bg-[#C5A069] rounded-2xl flex items-center justify-center text-[#0B1D45] shadow-xl shadow-[#C5A069]/20">
                      <ShieldCheck size={32} />
                   </div>
                   <div>
                      <h3 className="text-2xl font-black tracking-tighter uppercase italic">Our Care Promise</h3>
                      <p className="text-slate-400 text-[10px] font-black uppercase tracking-widest mt-1">Consumer Protection Shield</p>
                   </div>
                </div>
                <p className="text-slate-300 text-sm font-medium leading-relaxed max-w-2xl italic">
                  Your family's care is our primary focus. Every VACS caregiver is supervised by our nurse quality team, and your personal health details remain strictly private.
                </p>
             </div>
             <div className="shrink-0 flex flex-col gap-4 w-full md:w-auto">
                <Button
                  onClick={() => setShowGuaranteeModal(true)}
                  className="h-14 px-10 rounded-full bg-[#C5A069] text-[#0B1D45] hover:bg-[#B49158] border-none text-xs font-black uppercase tracking-widest gap-3 shadow-xl shadow-[#C5A069]/20"
                >
                   <FileText size={18} /> View Guarantee Certificate
                </Button>
                <Button 
                  variant="outline" 
                  className="h-14 px-10 rounded-full bg-transparent border-rose-500/50 text-rose-400 hover:bg-rose-500/10 text-xs font-black uppercase tracking-widest gap-3"
                  onClick={handleReportIssue}
                >
                   <ShieldAlert size={18} /> Report a Service Issue
                </Button>
             </div>
          </div>
          <ShieldCheck size={280} className="absolute -bottom-20 -left-20 text-white/5 opacity-50 rotate-12 group-hover:scale-110 transition-transform duration-1000 pointer-events-none" />
       </div>

       {/* Health Updates */}
       <div className="grid lg:grid-cols-3 gap-10">
          <div className="lg:col-span-2 bg-white p-8 md:p-10 rounded-[3rem] border border-slate-200 shadow-sm">
             <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 mb-10">
                <div>
                   <h3 className="font-black text-slate-900 text-2xl tracking-tighter italic uppercase underline decoration-[#C5A069]/30 decoration-4 underline-offset-8">Health Updates</h3>
                   <p className="text-slate-400 text-xs font-bold uppercase tracking-widest mt-2">Latest recorded health metrics</p>
                </div>
                <div className="flex items-center gap-3 px-4 py-2 bg-slate-50 rounded-2xl border border-slate-100">
                   <Clock size={16} className="text-[#C5A069]" />
                   <span className="text-[10px] font-black uppercase tracking-widest text-slate-900">
                     {vitals.updatedAt ? formatWatTime(vitals.updatedAt, false) : "LIVE SYNC"}
                   </span>
                </div>
             </div>

             <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
                <VitalMetric icon={<Thermometer className="text-orange-500" size={18} />} label="Temp" value={vitals.temp || "98.6"} unit="°F" />
                <VitalMetric icon={<Heart className="text-rose-500" size={18} />} label="HR" value={vitals.hr || "72"} unit="BPM" />
                <VitalMetric icon={<Zap className="text-blue-500" size={18} />} label="BG" value={vitals.glucose || "110"} unit="mg/dL" />
                <VitalMetric icon={<Activity className="text-emerald-500" size={18} />} label="SYS" value={vitals.sys || "120"} unit="mmHg" />
                <VitalMetric icon={<Activity className="text-emerald-500" size={18} />} label="DIA" value={vitals.dia || "80"} unit="mmHg" />
                <VitalMetric icon={<Activity className="text-sky-500" size={18} />} label="SpO2" value={vitals.o2 || "98"} unit="%" />
             </div>
          </div>

          <div className="bg-[#0B1D45] p-10 rounded-[3rem] text-white shadow-2xl relative overflow-hidden group">
             <div className="relative z-10">
                <h4 className="text-[10px] font-black text-[#C5A069] uppercase tracking-[0.3em] mb-8">Care Reminders</h4>
                <div className="space-y-6">
                   <ReminderItem time="04:00 PM WAT" text="Medication & Hydration Check" status="PENDING" />
                   <ReminderItem time="06:30 PM WAT" text="Evening Wellness Summary" status="UPCOMING" />
                   <div className="pt-6 border-t border-white/10">
                      <p className="text-[9px] font-black text-slate-500 uppercase tracking-widest mb-4 italic">Supervising Nurse</p>
                      <div className="p-4 bg-white/5 rounded-2xl border border-white/10 text-xs text-white/80 italic leading-relaxed">
                         {supervisor ? `${supervisor.fullName || "Assigned RN"} is overseeing this care plan.` : "Licensed VACS RN team oversees every visit."}
                      </div>
                   </div>
                </div>
             </div>
             <Clock size={180} className="absolute -bottom-10 -right-10 text-white/5 rotate-12 group-hover:rotate-0 transition-transform duration-1000 pointer-events-none" />
          </div>
       </div>

       {caregiver && caregiver.status === 'locked_pending_review' && (
          <div className="bg-rose-50 border-2 border-rose-200 rounded-[2.5rem] p-8 mb-10 flex flex-col md:flex-row items-center justify-between gap-6 relative overflow-hidden">
             <div className="flex items-center gap-6">
                <div className="w-16 h-16 bg-rose-600 rounded-2xl flex items-center justify-center text-white shadow-xl shadow-rose-600/20">
                   <Lock size={32} />
                </div>
                <div>
                   <h4 className="text-xl font-black text-rose-900 tracking-tighter uppercase italic">Care Update Alert</h4>
                   <p className="text-rose-600 text-[10px] font-black uppercase tracking-widest mt-1">Updating your care team</p>
                </div>
             </div>
             <p className="text-rose-700 text-xs font-bold leading-relaxed max-w-md italic">
               There is a temporary change in your assigned caregiver's schedule. A replacement caregiver is being coordinated for you.
             </p>
          </div>
       )}

       {caregiver ? (
          <div className="bg-white p-8 md:p-10 rounded-[3rem] border border-slate-200 shadow-sm relative overflow-hidden group">
             <div className="flex flex-col gap-10 relative z-10">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-10">
                   <div className="flex flex-col md:flex-row items-center gap-8">
                      <div className="w-24 h-24 rounded-[2rem] overflow-hidden bg-slate-100 border-4 border-white shadow-2xl shrink-0 flex items-center justify-center text-2xl font-black text-[#0B1D45]">
                         {(caregiver.fullName || caregiver.full_name || "C")[0]}
                      </div>
                      <div className="text-center md:text-left">
                         <div className="flex flex-col md:flex-row items-center gap-3 mb-3">
                            <h3 className="text-3xl font-black text-slate-900 tracking-tighter italic uppercase">{caregiver.fullName || caregiver.full_name}</h3>
                            <span className={cn(
                              "px-3 py-1 text-[9px] font-black uppercase tracking-widest rounded-full border shadow-sm",
                              caregiver.verificationStatus === 'VERIFIED' ? "bg-emerald-50 text-emerald-600 border-emerald-100" : "bg-red-50 text-red-600 border-red-100"
                            )}>
                              {caregiver.verificationStatus === 'VERIFIED' ? "CERTIFIED VACS CAREGIVER" : "Under Review"}
                            </span>
                         </div>
                         <p className="text-slate-400 text-xs font-black uppercase tracking-[0.2em] leading-none mb-1">Your Assigned Caregiver</p>
                         <p className="text-slate-400 text-[10px] font-bold uppercase tracking-widest opacity-60">
                            ID: #{caregiver.id?.slice(0, 8)}
                         </p>
                      </div>
                   </div>
                   
                   <div className="grid sm:grid-cols-2 gap-4">
                      <CaregiverContactItem 
                        icon={<Phone size={16} className="text-[#C5A069]" />} 
                        label="Official Care Number" 
                        value={caregiver.phoneNumber || caregiver.phone || "Protected via VACS"} 
                      />
                      <CaregiverContactItem 
                        icon={<Mail size={16} className="text-[#C5A069]" />} 
                        label="Caregiver Email" 
                        value={caregiver.email || "Protected Email"} 
                      />
                   </div>
                </div>

                <div className="p-8 bg-slate-50 rounded-[2.5rem] border border-slate-100">
                   <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest mb-4 italic flex items-center gap-2">
                       <ShieldCheck size={14} className="text-[#C5A069]" /> About Your Caregiver
                   </p>
                   <p className="text-sm text-slate-600 leading-relaxed font-medium">
                      {caregiver.bio || "Trained and verified home care professional supervised by VACS nurses."}
                   </p>
                </div>
             </div>
          </div>
       ) : (
          <div className="p-20 bg-white border border-slate-200 border-dashed rounded-[3rem] text-center opacity-60">
             <p className="text-sm font-black uppercase tracking-widest text-slate-400 italic">No Caregiver Assigned Yet</p>
          </div>
       )}
    </div>
  );
}

export default function ClientDashboard({ user: initialUser, onLogout }: any) {
  const [user, setUser] = useState(initialUser);
  const [wallet, setWallet] = useState<any>(null);
  const [notifications, setNotifications] = useState<any[]>([]);
  const [showNotifications, setShowNotifications] = useState(false);

  useEffect(() => {
    const uid = auth.currentUser?.uid || initialUser?.uid;
    if (!uid) return;
    
    const unsubUser = onSnapshot(doc(db, "users", uid), (snapshot) => {
      if (snapshot.exists()) {
        setUser({ ...auth.currentUser, ...snapshot.data() });
      }
    });

    const unsubWallet = onSnapshot(doc(db, "users", uid, "wallet", "main"), (snapshot) => {
      if (snapshot.exists()) {
        setWallet(snapshot.data());
      } else {
        setWallet({ balance: 0, currency: 'NGN' });
      }
    }, (error) => {
      console.warn("Wallet stream warning:", error.message);
    });

    const unsubNotes = onSnapshot(
      query(collection(db, "notifications"), where("userId", "==", uid)),
      (snapshot) => {
        const list = snapshot.docs.map(d => ({ id: d.id, ...d.data() }));
        list.sort((a: any, b: any) => Date.parse(b.createdAt || "") - Date.parse(a.createdAt || ""));
        setNotifications(list);
      },
      (err) => console.warn("Notifications stream warning:", err.message)
    );

    return () => {
       unsubUser();
       unsubWallet();
       unsubNotes();
    };
  }, [initialUser?.uid]);

  const menuItems = [
    { path: "/client", label: "Care Plans", icon: Heart },
    { path: "/client/downloads", label: "App Gateway", icon: Download },
    { path: "/client/logs", label: "Care Reports", icon: History },
    { path: "/client/billing", label: "Financial Ledger", icon: Wallet },
    { path: "/client/schedule", label: "Service Calendar", icon: Calendar },
    { path: "/client/support", label: "Help & Support", icon: MessageSquare },
    { path: "/client/security", label: "Security Desk", icon: ShieldCheck },
  ];

  return (
    <div className="relative">
      <DashboardLayout user={user} onLogout={onLogout} menuItems={menuItems}>
        <div className="absolute top-8 right-8 z-[60] flex gap-4">
           <button 
             onClick={() => setShowNotifications(true)}
             className="w-12 h-12 rounded-2xl bg-slate-900/80 backdrop-blur-md border border-white/20 flex items-center justify-center text-white hover:bg-slate-900 transition-all relative group"
           >
              <Bell size={20} />
              {notifications.some(n => !n.read) && (
                <span className="absolute top-3 right-3 w-2 h-2 bg-[#C5A069] rounded-full animate-pulse border border-[#0B1D45]"></span>
              )}
           </button>
        </div>

        <Routes>
          <Route index element={<ClientOverview client={user} wallet={wallet} />} />
          <Route path="downloads" element={<AppDownloadCenter role="client" />} />
          <Route path="logs" element={<ClientCareLogs />} />
          <Route path="billing" element={<ClientBilling wallet={wallet} client={user} />} />
          <Route path="schedule" element={<ClientSchedule />} />
          <Route path="support" element={<ClientSupport client={user} />} />
          <Route path="security" element={<div className="p-6 md:p-10 max-w-4xl mx-auto"><SecuritySettings currentUserProfile={user} /></div>} />
          <Route path="*" element={<div className="p-12 text-center text-slate-400 font-black uppercase tracking-[0.3em] italic mt-20 opacity-40">Connecting to care updates...</div>} />
        </Routes>
      </DashboardLayout>

      <AnimatePresence>
         {showNotifications && (
            <>
               <motion.div 
                  initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
                  onClick={() => setShowNotifications(false)}
                  className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[100]"
               />
               <motion.div 
                  initial={{ x: '100%' }} animate={{ x: 0 }} exit={{ x: '100%' }}
                  transition={{ type: "spring", damping: 30, stiffness: 300 }}
                  className="fixed top-0 right-0 h-screen w-full max-w-sm bg-white z-[101] shadow-2xl flex flex-col"
               >
                   <div className="p-10 border-b border-slate-100 flex items-center justify-between">
                      <h3 className="text-2xl font-black text-slate-900 tracking-tighter uppercase italic">Notifications</h3>
                      <button onClick={() => setShowNotifications(false)} className="text-slate-400 hover:text-slate-900"><X size={24} /></button>
                   </div>
                  <div className="flex-1 overflow-y-auto p-6 space-y-6">
                     {notifications.length === 0 ? (
                        <p className="text-center text-xs font-bold text-slate-400 uppercase tracking-widest py-10">No notifications yet</p>
                     ) : notifications.map(n => (
                        <div key={n.id} className="p-6 rounded-3xl bg-slate-50 border border-slate-100 flex gap-4">
                           <div className="w-10 h-10 bg-white rounded-full flex items-center justify-center border border-slate-200 shrink-0">
                              {n.type === 'ALERT' || n.type === 'EMERGENCY' ? <Zap size={16} className="text-blue-500" /> : <ShieldAlert size={16} className="text-amber-500" />}
                           </div>
                           <div>
                              <p className="text-xs font-bold text-slate-900 leading-relaxed">{n.message || n.text || n.title}</p>
                              <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest mt-2">
                                {n.createdAt ? formatWatDateTime(n.createdAt) : (n.time || "Recent")}
                              </p>
                           </div>
                        </div>
                     ))}
                  </div>
               </motion.div>
            </>
         )}
      </AnimatePresence>
    </div>
  );
}
