import { useState, useEffect } from "react";
import { Link, useLocation } from "react-router-dom";
import { motion, AnimatePresence } from "motion/react";
import { Button } from "../ui/Button";
import {
  ShieldAlert,
  LogOut,
  Bell,
  X,
  Radio,
  Info,
  Menu,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import { cn } from "../../lib/utils";
import { auth, db } from "../../lib/firebase";
import {
  collection,
  query,
  where,
  onSnapshot,
  updateDoc,
  doc,
} from "firebase/firestore";
import Logo from "../ui/Logo";
import RolePreviewSwitcher from "../care/RolePreviewSwitcher";
import EmergencyBroadcastModal from "../care/EmergencyBroadcastModal";
import EmergencyBroadcastBanner from "../care/EmergencyBroadcastBanner";
import { WatLiveClockBadge } from "../care/ShiftTimerAndHandover";
import { formatWatTime } from "../../lib/nigeriaTime";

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

export default function DashboardLayout({
  user,
  onLogout,
  children,
  menuItems,
}: any) {
  const location = useLocation();
  const [isNotifOpen, setIsNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState<any[]>([]);
  const [isBroadcastModalOpen, setIsBroadcastModalOpen] = useState(false);
  const [broadcastFeedback, setBroadcastFeedback] = useState<string | null>(
    null
  );
  const [isSidebarExpanded, setIsSidebarExpanded] = useState(true);
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);

  useEffect(() => {
    const uid = auth.currentUser?.uid || user?.uid;
    if (!uid) return;

    const q = query(
      collection(db, "notifications"),
      where("userId", "==", uid)
    );

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const list = snapshot.docs
          .map((d) => {
            const data: any = d.data();
            return {
              id: d.id,
              ...data,
              text: data.text || data.message || "",
              title: data.title || data.type || "Care Update",
              time:
                data.time ||
                (data.createdAt
                  ? formatWatTime(toMs(data.createdAt), false)
                  : "Now"),
            };
          })
          .sort((a, b) => toMs(b.createdAt) - toMs(a.createdAt))
          .slice(0, 15);
        setNotifications(list);
      },
      (err) => {
        console.warn("Notifications listener:", err.message);
      }
    );

    return () => unsubscribe();
  }, [user?.uid]);

  const handleMarkAllSynchronized = async () => {
    const unread = notifications.filter((n: any) => !n.read);
    try {
      await Promise.all(
        unread.map((n: any) =>
          updateDoc(doc(db, "notifications", n.id), {
            read: true,
            synchronizedAt: new Date().toISOString(),
          })
        )
      );
      setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    } catch (err) {
      console.warn("Mark synchronized error:", err);
    }
  };

  const unreadCount = notifications.filter((n: any) => !n.read).length;

  const displayUser = user;
  const isSuper =
    displayUser?.email?.toLowerCase().trim() === "princewill.iwuoha@gmail.com" ||
    displayUser?.isSuper === true;
  const canSwitchRoleOrPersona = isSuper || displayUser?.role === "CAREGIVER";
  const isViewingSuperAdminRoute =
    location.pathname.startsWith("/superadmin") ||
    location.pathname.startsWith("/admin");

  if (!displayUser) return null;

  const activeNavItem =
    menuItems.find((m: any) => m.path === location.pathname) || menuItems[0];
  const initials =
    displayUser.full_name
      ?.split(" ")
      .map((n: string) => n[0])
      .join("") ||
    displayUser.fullName
      ?.split(" ")
      .map((n: string) => n[0])
      .join("") ||
    "V";

  return (
    <div className="flex h-screen bg-[#F8FAFC] text-[#1E293B] overflow-hidden font-sans">
      {/* Mobile Sidebar Backdrop */}
      {isMobileSidebarOpen && (
        <div
          onClick={() => setIsMobileSidebarOpen(false)}
          className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs z-40 md:hidden"
        />
      )}

      {/* Responsive Navigation Rail / Sidebar (Mobile drawer | Tablet 88px rail | Desktop 256px sidebar) */}
      <aside
        className={cn(
          "fixed md:static inset-y-0 left-0 bg-[#0F4C5C] text-white flex flex-col shrink-0 transition-all duration-200 z-50 border-r border-[#0B3945]",
          isMobileSidebarOpen
            ? "w-64 translate-x-0"
            : "-translate-x-full md:translate-x-0",
          isSidebarExpanded ? "md:w-20 lg:w-64" : "md:w-20"
        )}
      >
        <div className="h-16 px-4 border-b border-white/15 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <Logo size="sm" inverted />
            <div
              className={cn(
                "min-w-0 flex-col leading-tight",
                isSidebarExpanded ? "flex md:hidden lg:flex" : "hidden"
              )}
            >
              <span className="text-sm font-bold tracking-tight text-white truncate">
                VACS Staff
              </span>
              <span className="text-xs text-teal-100 truncate">
                Home Care Operations
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setIsSidebarExpanded(!isSidebarExpanded)}
            aria-label={isSidebarExpanded ? "Collapse sidebar" : "Expand sidebar"}
            className="hidden lg:inline-flex items-center justify-center w-9 h-9 rounded-lg text-teal-100 hover:bg-white/10 hover:text-white cursor-pointer shrink-0"
          >
            {isSidebarExpanded ? (
              <ChevronLeft size={18} />
            ) : (
              <ChevronRight size={18} />
            )}
          </button>

          <button
            type="button"
            onClick={() => setIsMobileSidebarOpen(false)}
            aria-label="Close navigation menu"
            className="md:hidden inline-flex items-center justify-center min-h-[44px] min-w-[44px] rounded-lg text-teal-100 hover:bg-white/10"
          >
            <X size={20} />
          </button>
        </div>

        <nav className="flex-1 py-4 px-2.5 lg:px-3 space-y-1.5 overflow-y-auto">
          {menuItems.map((item: any) => {
            const isActive = location.pathname === item.path;
            return (
              <Link
                key={item.path}
                to={item.path}
                onClick={() => setIsMobileSidebarOpen(false)}
                title={item.label}
                className={cn(
                  "flex items-center gap-3 px-3 py-2.5 min-h-[44px] rounded-xl text-sm font-medium transition-colors",
                  isSidebarExpanded
                    ? "md:justify-center lg:justify-start"
                    : "md:justify-center",
                  isActive
                    ? "bg-white text-[#0F4C5C] font-semibold shadow-sm"
                    : "text-teal-50 hover:text-white hover:bg-white/10"
                )}
              >
                <item.icon size={18} className="shrink-0" />
                <span
                  className={cn(
                    "truncate",
                    isSidebarExpanded ? "inline md:hidden lg:inline" : "hidden"
                  )}
                >
                  {item.label}
                </span>
              </Link>
            );
          })}
        </nav>

        <div className="p-3 border-t border-white/15 shrink-0">
          <div className="bg-white/10 rounded-xl p-3 border border-white/10">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-full bg-white text-[#0F4C5C] flex items-center justify-center text-xs font-bold shrink-0">
                {initials.slice(0, 2)}
              </div>
              <div
                className={cn(
                  "min-w-0 flex-1",
                  isSidebarExpanded ? "block md:hidden lg:block" : "hidden"
                )}
              >
                <p className="text-sm font-semibold text-white truncate">
                  {displayUser.full_name || displayUser.fullName}
                </p>
                <p className="text-xs text-teal-100 truncate">
                  {isSuper
                    ? "Super Admin"
                    : displayUser.role?.replace("_", " ")}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onLogout()}
              className={cn(
                "w-full mt-3 min-h-[40px] px-2.5 rounded-lg text-xs font-semibold text-teal-50 hover:text-white hover:bg-white/10 flex items-center gap-2 transition-colors cursor-pointer",
                isSidebarExpanded
                  ? "justify-start md:justify-center lg:justify-start"
                  : "justify-center"
              )}
              title="Sign Out"
            >
              <LogOut size={15} className="shrink-0" />
              <span
                className={cn(
                  isSidebarExpanded ? "inline md:hidden lg:inline" : "hidden"
                )}
              >
                Sign Out
              </span>
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Workspace */}
      <main className="flex-1 flex flex-col min-w-0 overflow-hidden relative">
        {/* Top Bar Contract: Compact single row */}
        <header className="h-16 bg-white border-b border-[#E2E8F0] flex items-center justify-between gap-3 px-4 md:px-6 shrink-0 z-20">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setIsMobileSidebarOpen(true)}
              className="md:hidden inline-flex items-center justify-center min-h-[44px] min-w-[44px] rounded-xl text-[#1E293B] hover:bg-slate-100 shrink-0"
              aria-label="Open navigation menu"
            >
              <Menu size={20} />
            </button>
            <h1 className="text-lg sm:text-xl font-bold text-[#1E293B] tracking-tight truncate min-w-0">
              {activeNavItem?.label || "Overview"}
            </h1>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <div className="hidden sm:block">
              <WatLiveClockBadge compact />
            </div>

            {canSwitchRoleOrPersona && (
              <div className="hidden xl:block">
                <RolePreviewSwitcher user={displayUser} compact />
              </div>
            )}

            <button
              type="button"
              onClick={() => setIsNotifOpen(true)}
              className="relative inline-flex items-center justify-center min-h-[44px] min-w-[44px] text-[#1E293B] bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl hover:bg-slate-100 transition-colors cursor-pointer"
              aria-label="Open notifications"
            >
              <Bell size={18} />
              {unreadCount > 0 && (
                <span className="absolute -top-1.5 -right-1.5 min-w-[20px] h-5 px-1 bg-[#991B1B] text-white text-xs flex items-center justify-center rounded-full border-2 border-white font-semibold tabular-nums">
                  {unreadCount}
                </span>
              )}
            </button>

            {/* STRICT VISIBILITY RULE: Emergency Broadcast button ONLY visible to Super Admin in Super Admin view */}
            {isSuper && isViewingSuperAdminRoute && (
              <Button
                type="button"
                onClick={() => setIsBroadcastModalOpen(true)}
                variant="danger"
                size="sm"
                className="gap-2"
              >
                <Radio size={15} />
                <span className="hidden sm:inline">Emergency Broadcast</span>
                <span className="sm:hidden">Alert</span>
              </Button>
            )}
          </div>
        </header>

        {/* Responsive Role Preview Strip on Mobile/Tablet (prevents top-bar crowding) */}
        {canSwitchRoleOrPersona && (
          <div className="xl:hidden bg-white border-b border-[#E2E8F0] px-4 md:px-6 py-2 flex items-center justify-between gap-3 shrink-0">
            <span className="text-xs font-semibold text-[#475569] shrink-0 hidden sm:inline">
              {isSuper ? "Role Preview:" : "Staff Switcher:"}
            </span>
            <RolePreviewSwitcher user={displayUser} compact />
          </div>
        )}

        <div className="flex-1 overflow-y-auto">
          <div className="max-w-7xl mx-auto w-full p-4 md:p-6 pb-24 md:pb-8">
            <EmergencyBroadcastBanner user={displayUser} />

            {broadcastFeedback && (
              <div className="mb-6 p-4 rounded-xl bg-[#D1FAE5] border border-[#A7F3D0] text-[#065F46] text-sm font-semibold flex items-center justify-between gap-3">
                <span className="min-w-0 break-words">{broadcastFeedback}</span>
                <button
                  type="button"
                  onClick={() => setBroadcastFeedback(null)}
                  className="p-1.5 hover:bg-white/60 rounded-lg cursor-pointer shrink-0"
                  aria-label="Dismiss notice"
                >
                  <X size={16} />
                </button>
              </div>
            )}

            {children}
          </div>
        </div>

        {/* Mobile Bottom Navigation - Compact Thumb Friendly Bar (12px labels, >=44px targets) */}
        <nav
          aria-label="Mobile navigation"
          className="md:hidden fixed bottom-0 left-0 right-0 h-16 bg-white border-t border-[#E2E8F0] grid grid-cols-5 items-center px-1 z-40 shadow-[0_-4px_16px_rgba(15,23,42,0.06)]"
        >
          {menuItems.slice(0, 4).map((item: any) => {
            const isActive = location.pathname === item.path;
            return (
              <Link
                key={item.path}
                to={item.path}
                className={cn(
                  "flex flex-col items-center justify-center gap-0.5 min-h-[44px] px-1 rounded-xl transition-colors min-w-0",
                  isActive ? "text-[#0F4C5C] font-semibold" : "text-[#475569]"
                )}
              >
                <item.icon size={18} />
                <span className="text-[12px] leading-tight truncate w-full text-center">
                  {item.label.split(" ")[0]}
                </span>
              </Link>
            );
          })}
          <button
            type="button"
            onClick={() => setIsMobileSidebarOpen(true)}
            className="flex flex-col items-center justify-center gap-0.5 min-h-[44px] px-1 rounded-xl text-[#475569] cursor-pointer"
          >
            <Menu size={18} />
            <span className="text-[12px] leading-tight">More</span>
          </button>
        </nav>

        {/* Super Admin Exclusive Emergency Broadcast Modal */}
        {isSuper && (
          <EmergencyBroadcastModal
            isOpen={isBroadcastModalOpen}
            onClose={() => setIsBroadcastModalOpen(false)}
            user={displayUser}
            onSent={(msg) => {
              setBroadcastFeedback(msg);
              setTimeout(() => setBroadcastFeedback(null), 6000);
            }}
          />
        )}

        {/* Side Notification Panel */}
        <AnimatePresence>
          {isNotifOpen && (
            <>
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={() => setIsNotifOpen(false)}
                className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs z-[100]"
              />
              <motion.div
                initial={{ x: "100%" }}
                animate={{ x: 0 }}
                exit={{ x: "100%" }}
                transition={{ type: "spring", damping: 28, stiffness: 260 }}
                className="fixed right-0 top-0 bottom-0 w-full max-w-sm bg-white shadow-2xl z-[101] flex flex-col border-l border-[#E2E8F0]"
              >
                <div className="p-5 bg-[#0F4C5C] text-white flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="text-lg font-bold tracking-tight">
                      Care Notifications
                    </h3>
                    <p className="text-xs text-teal-100 mt-0.5">
                      Live care updates and alerts
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsNotifOpen(false)}
                    className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center hover:bg-white/10 rounded-xl transition-colors cursor-pointer"
                    aria-label="Close notifications"
                  >
                    <X size={20} />
                  </button>
                </div>

                <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-3 bg-[#F8FAFC]">
                  <div className="p-4 bg-white rounded-xl border border-[#E2E8F0]">
                    <div className="flex items-center gap-2 mb-1.5 text-[#0F4C5C]">
                      <ShieldAlert size={16} />
                      <span className="text-xs font-semibold">
                        Care Quality Standard
                      </span>
                    </div>
                    <p className="text-sm text-[#475569] leading-relaxed">
                      Confirm hand hygiene and review the client’s Daily Care Routine before beginning each visit.
                    </p>
                  </div>

                  {notifications.map((n: any) => (
                    <div
                      key={n.id}
                      className={cn(
                        "p-4 bg-white rounded-xl border transition-colors",
                        n.read
                          ? "border-[#E2E8F0] opacity-80"
                          : "border-[#0F4C5C]/40"
                      )}
                    >
                      <div className="flex gap-3 min-w-0">
                        <div className="shrink-0 w-9 h-9 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] flex items-center justify-center text-[#0F4C5C]">
                          <Info size={16} />
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between gap-2 mb-1">
                            <span className="text-xs font-semibold text-[#475569] truncate">
                              {n.type || "Update"}
                            </span>
                            <span className="text-xs text-[#475569] tabular-nums shrink-0">
                              {n.time || "Now"}
                            </span>
                          </div>
                          <h4 className="text-sm font-bold text-[#1E293B] break-words mb-1">
                            {n.title}
                          </h4>
                          <p className="text-sm text-[#475569] leading-relaxed break-words">
                            {n.text}
                          </p>
                        </div>
                      </div>
                    </div>
                  ))}

                  {notifications.length === 0 && (
                    <div className="py-12 text-center">
                      <Bell
                        size={36}
                        className="mx-auto mb-3 text-slate-300"
                      />
                      <p className="text-sm font-medium text-[#475569]">
                        All caught up. No active alerts.
                      </p>
                    </div>
                  )}
                </div>

                <div className="p-4 bg-white border-t border-[#E2E8F0]">
                  <Button
                    type="button"
                    onClick={handleMarkAllSynchronized}
                    className="w-full"
                  >
                    Mark All Read
                  </Button>
                </div>
              </motion.div>
            </>
          )}
        </AnimatePresence>
      </main>
    </div>
  );
}
