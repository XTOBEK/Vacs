import { useState, useEffect, useMemo, useRef } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { motion, AnimatePresence } from "motion/react";
import { Button } from "../ui/Button";
import {
  ShieldAlert,
  LogOut,
  Bell,
  X,
  Info,
  Menu,
  ChevronLeft,
  ChevronRight,
  Search,
  Inbox,
  ArrowRight,
  ClipboardList,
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
import EmergencyBroadcastBanner from "../care/EmergencyBroadcastBanner";
import { WatLiveClockBadge } from "../care/ShiftTimerAndHandover";
import { formatWatTime } from "../../lib/nigeriaTime";
import { isUnreadPendingStatus, useVacsData } from "../../context/VacsDataContext";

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
  const navigate = useNavigate();
  const { clientEnrollments } = useVacsData();
  const [isNotifOpen, setIsNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState<any[]>([]);
  const [isSidebarExpanded, setIsSidebarExpanded] = useState(true);
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);
  const [headerQuery, setHeaderQuery] = useState("");
  const [searchFocused, setSearchFocused] = useState(false);
  const searchRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (searchRef.current && !searchRef.current.contains(e.target as Node)) {
        setSearchFocused(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, []);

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

  const displayUser = user;
  const isSuper =
    displayUser?.email?.toLowerCase().trim() === "princewill.iwuoha@gmail.com" ||
    displayUser?.isSuper === true;

  const isStaffOps =
    isSuper ||
    displayUser?.role === "ADMIN" ||
    displayUser?.role === "RN";

  const pendingAssessments = useMemo(
    () => clientEnrollments.filter((e) => isUnreadPendingStatus(e.status)),
    [clientEnrollments]
  );

  const unreadCount = notifications.filter((n: any) => !n.read).length;
  const combinedBadgeCount =
    unreadCount + (isStaffOps ? pendingAssessments.length : 0);

  const assessmentTargetRoute = useMemo(() => {
    const found = (menuItems || []).find(
      (item: any) =>
        item.path?.includes("/assessments") ||
        item.path?.includes("/enrollments") ||
        item.path?.includes("/applicants")
    );
    return found?.path || (menuItems?.[0]?.path ?? "/");
  }, [menuItems]);

  const searchResults = useMemo(() => {
    const q = headerQuery.trim().toLowerCase();
    if (!q) return [];
    const navMatches = (menuItems || [])
      .filter(
        (m: any) =>
          String(m.label || "").toLowerCase().includes(q) ||
          String(m.section || "").toLowerCase().includes(q)
      )
      .slice(0, 5)
      .map((m: any) => ({
        id: `nav-${m.path}`,
        label: m.label,
        meta: m.section || "Workspace Section",
        path: m.path,
      }));

    const enrollmentMatches = isStaffOps
      ? clientEnrollments
          .filter(
            (e) =>
              String(e.clientName || "").toLowerCase().includes(q) ||
              String(e.id || "").toLowerCase().includes(q) ||
              String(e.serviceTierLabel || "").toLowerCase().includes(q)
          )
          .slice(0, 4)
          .map((e) => ({
            id: `enroll-${e.id}`,
            label: e.clientName || "Client Assessment",
            meta: `${e.serviceTierLabel || e.serviceTier} · ${e.status}`,
            path: assessmentTargetRoute,
          }))
      : [];

    return [...navMatches, ...enrollmentMatches].slice(0, 7);
  }, [headerQuery, menuItems, clientEnrollments, isStaffOps, assessmentTargetRoute]);

  if (!displayUser) return null;

  const fullNameText =
    displayUser.full_name || displayUser.fullName || "Team Member";
  const initials =
    fullNameText
      ?.split(" ")
      .map((n: string) => n[0])
      .join("") || "V";

  const greetingSubject = isSuper
    ? "Administrator"
    : displayUser.role === "ADMIN"
    ? "Coordinator"
    : fullNameText.split(" ")[0] || "Team Member";

  const shortBadgeLabel = isSuper
    ? "Admin"
    : displayUser.role === "ADMIN"
    ? "Coordinator"
    : displayUser.role === "RN"
    ? "RN"
    : fullNameText.split(" ")[0] || "Portal";

  return (
    <div className="flex h-screen bg-[#F7F8FA] text-[#263044] overflow-hidden font-sans">
      {/* Mobile Sidebar Backdrop */}
      {isMobileSidebarOpen && (
        <div
          onClick={() => setIsMobileSidebarOpen(false)}
          className="fixed inset-0 bg-[#212E61]/50 backdrop-blur-xs z-40 md:hidden"
        />
      )}

      {/* Responsive Navigation Rail / Sidebar (Mobile drawer | Tablet 80px rail | Desktop 256px sidebar) */}
      <aside
        className={cn(
          "fixed md:static inset-y-0 left-0 bg-[#212E61] text-white flex flex-col shrink-0 transition-all duration-200 z-50 border-r border-white/10",
          isMobileSidebarOpen
            ? "w-64 translate-x-0"
            : "-translate-x-full md:translate-x-0",
          isSidebarExpanded ? "md:w-20 lg:w-64" : "md:w-20"
        )}
      >
        <div className="h-16 px-4 border-b border-white/15 flex items-center justify-between gap-2 shrink-0">
          <Link to="/" className="flex items-center gap-2.5 min-w-0">
            <Logo size="sm" inverted />
            <div
              className={cn(
                "min-w-0 flex-col leading-tight",
                isSidebarExpanded ? "flex md:hidden lg:flex" : "hidden"
              )}
            >
              <span className="text-xs font-extrabold tracking-tight uppercase text-white truncate">
                Visiting Angels<sup className="text-[0.6em] ml-0.5">&reg;</sup>
              </span>
              <span className="text-[11px] font-semibold text-[#CEA663] truncate">
                Caregivers Solutions
              </span>
            </div>
          </Link>

          <button
            type="button"
            onClick={() => setIsSidebarExpanded(!isSidebarExpanded)}
            aria-label={isSidebarExpanded ? "Collapse sidebar" : "Expand sidebar"}
            className="hidden lg:inline-flex items-center justify-center w-8 h-8 rounded-lg text-[#A3C7CF] hover:bg-white/10 hover:text-white cursor-pointer shrink-0"
          >
            {isSidebarExpanded ? (
              <ChevronLeft size={17} />
            ) : (
              <ChevronRight size={17} />
            )}
          </button>

          <button
            type="button"
            onClick={() => setIsMobileSidebarOpen(false)}
            aria-label="Close navigation menu"
            className="md:hidden inline-flex items-center justify-center min-h-[44px] min-w-[44px] rounded-lg text-[#A3C7CF] hover:bg-white/10"
          >
            <X size={20} />
          </button>
        </div>

        <nav className="flex-1 py-4 px-2.5 lg:px-3 space-y-1 overflow-y-auto">
          {menuItems.map((item: any, idx: number) => {
            const prevSection = idx > 0 ? menuItems[idx - 1]?.section : undefined;
            const showSectionHeader =
              Boolean(item.section) && item.section !== prevSection;

            const stripQuery = (url: string) => url.split("?")[0];
            const hasSubItems = Array.isArray(item.subItems) && item.subItems.length > 0;
            const matchesCustomPaths =
              Array.isArray(item.matchPaths) &&
              item.matchPaths.some((p: string) => location.pathname === stripQuery(p));
            const isExactActive =
              location.pathname === stripQuery(item.path) || matchesCustomPaths;
            const isChildActive =
              hasSubItems &&
              item.subItems.some(
                (sub: any) => location.pathname === stripQuery(sub.matchPath || sub.path)
              );
            const isActiveCollapsed = isExactActive || (isChildActive && !isSidebarExpanded);
            const badgeCount =
              typeof item.badgeCount === "number" && item.badgeCount > 0
                ? item.badgeCount
                : 0;

            return (
              <div key={item.path} className="space-y-1">
                {showSectionHeader && (
                  <div
                    className={cn(
                      "pt-4 pb-1 px-3 text-[11px] font-bold uppercase tracking-wider text-[#A3C7CF]/80",
                      isSidebarExpanded ? "block md:hidden lg:block" : "hidden"
                    )}
                  >
                    {item.section}
                  </div>
                )}
                {showSectionHeader && !isSidebarExpanded && (
                  <div className="my-2 border-t border-white/10" />
                )}

                <Link
                  to={item.path}
                  onClick={() => setIsMobileSidebarOpen(false)}
                  title={item.label}
                  className={cn(
                    "relative flex items-center justify-between gap-2.5 px-3 py-2.5 min-h-[42px] rounded-xl text-sm font-medium transition-colors",
                    isSidebarExpanded
                      ? "md:justify-center lg:justify-between"
                      : "md:justify-center",
                    isExactActive || isActiveCollapsed
                      ? "bg-gradient-to-r from-[#C89B52] via-[#D8B272] to-[#E5C58A] text-[#212E61] font-bold shadow-sm"
                      : isChildActive
                      ? "bg-white/15 text-white font-semibold"
                      : "text-[#E6EAF0]/90 hover:text-white hover:bg-white/10"
                  )}
                >
                  <span className="flex items-center gap-3 min-w-0">
                    <item.icon size={18} className="shrink-0" />
                    <span
                      className={cn(
                        "truncate",
                        isSidebarExpanded ? "inline md:hidden lg:inline" : "hidden"
                      )}
                    >
                      {item.label}
                    </span>
                  </span>

                  {badgeCount > 0 && (
                    <span
                      className={cn(
                        "shrink-0 min-w-[20px] h-5 px-1.5 rounded-full text-[11px] font-bold flex items-center justify-center tabular-nums",
                        isExactActive || isActiveCollapsed
                          ? "bg-[#212E61] text-[#CEA663]"
                          : "bg-[#CEA663] text-[#212E61]",
                        isSidebarExpanded ? "inline-flex md:hidden lg:inline-flex" : "hidden"
                      )}
                    >
                      {badgeCount}
                    </span>
                  )}
                </Link>

                {hasSubItems && (
                  <div
                    className={cn(
                      "space-y-1 pl-4 ml-4 border-l border-white/15",
                      isSidebarExpanded ? "block md:hidden lg:block" : "hidden"
                    )}
                  >
                    {item.subItems.map((sub: any) => {
                      const subActive =
                        location.pathname === stripQuery(sub.matchPath || sub.path);
                      const SubIcon = sub.icon;
                      return (
                        <Link
                          key={sub.path}
                          to={sub.path}
                          onClick={() => setIsMobileSidebarOpen(false)}
                          title={sub.label}
                          className={cn(
                            "flex items-center gap-2.5 px-3 py-2 min-h-[42px] rounded-xl text-sm transition-colors min-w-0",
                            subActive
                              ? "bg-gradient-to-r from-[#C89B52] via-[#D8B272] to-[#E5C58A] text-[#212E61] font-bold shadow-sm"
                              : "text-[#E6EAF0]/80 hover:text-white hover:bg-white/10 font-medium"
                          )}
                        >
                          {SubIcon && <SubIcon size={16} className="shrink-0" />}
                          <span className="truncate">{sub.label}</span>
                        </Link>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </nav>

        <div className="p-3 border-t border-white/15 shrink-0">
          <div className="bg-white/10 rounded-xl p-3 border border-white/10">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-full bg-[#CEA663] text-[#212E61] flex items-center justify-center text-xs font-bold shrink-0">
                {initials.slice(0, 2)}
              </div>
              <div
                className={cn(
                  "min-w-0 flex-1",
                  isSidebarExpanded ? "block md:hidden lg:block" : "hidden"
                )}
              >
                <p className="text-sm font-semibold text-white truncate">
                  {fullNameText}
                </p>
                <p className="text-xs text-[#A3C7CF] truncate">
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
                "w-full mt-3 min-h-[40px] px-2.5 rounded-lg text-xs font-semibold text-[#E6EAF0] hover:text-white hover:bg-white/10 flex items-center gap-2 transition-colors cursor-pointer",
                isSidebarExpanded
                  ? "justify-start md:justify-center lg:justify-start"
                  : "justify-center"
              )}
              title="Logout"
            >
              <LogOut size={15} className="shrink-0" />
              <span
                className={cn(
                  isSidebarExpanded ? "inline md:hidden lg:inline" : "hidden"
                )}
              >
                Logout
              </span>
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Workspace */}
      <main className="flex-1 flex flex-col min-w-0 overflow-hidden relative">
        {/* Top Bar Contract: Search + WAT Clock + Inbox + Notifications + User Pill */}
        <header className="h-16 bg-white border-b border-[#E6EAF0] flex items-center justify-between gap-3 px-4 md:px-6 shrink-0 z-20">
          <div className="flex items-center gap-3 min-w-0 flex-1">
            <button
              type="button"
              onClick={() => setIsMobileSidebarOpen(true)}
              className="md:hidden inline-flex items-center justify-center min-h-[44px] min-w-[44px] rounded-xl text-[#212E61] hover:bg-[#F7F8FA] shrink-0"
              aria-label="Open navigation menu"
            >
              <Menu size={20} />
            </button>

            <h1 className="text-base sm:text-lg font-bold text-[#212E61] tracking-tight truncate shrink-0">
              Welcome back, {greetingSubject}!
            </h1>

            {/* Quick Search Bar (Desktop) */}
            <div ref={searchRef} className="relative hidden lg:block max-w-xs w-full ml-3">
              <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#667085] pointer-events-none" />
              <input
                type="text"
                value={headerQuery}
                onFocus={() => setSearchFocused(true)}
                onChange={(e) => {
                  setHeaderQuery(e.target.value);
                  setSearchFocused(true);
                }}
                placeholder="Search modules, clients, or assessments..."
                className="w-full h-10 pl-9 pr-3 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] text-xs sm:text-sm text-[#263044] placeholder:text-[#667085] focus:outline-none focus:border-[#212E61] focus:bg-white transition-colors"
              />
              {searchFocused && headerQuery.trim().length > 0 && (
                <div className="absolute left-0 right-0 top-full mt-1.5 bg-white border border-[#E6EAF0] rounded-xl shadow-lg py-1.5 z-50">
                  {searchResults.length > 0 ? (
                    searchResults.map((res) => (
                      <button
                        key={res.id}
                        type="button"
                        onClick={() => {
                          navigate(res.path);
                          setHeaderQuery("");
                          setSearchFocused(false);
                        }}
                        className="w-full px-3.5 py-2 text-left hover:bg-[#EEF6F6] flex items-center justify-between gap-2 transition-colors cursor-pointer"
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-[#212E61] truncate">
                            {res.label}
                          </p>
                          <p className="text-[11px] text-[#667085] truncate">
                            {res.meta}
                          </p>
                        </div>
                        <ArrowRight size={13} className="text-[#667085] shrink-0" />
                      </button>
                    ))
                  ) : (
                    <div className="px-3.5 py-3 text-xs text-[#667085]">
                      No matching workspace routes or records.
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
            <div className="hidden md:block">
              <WatLiveClockBadge compact />
            </div>

            {isStaffOps && (
              <Link
                to={assessmentTargetRoute}
                title="Pending Client Assessments & Enrollments"
                className="relative inline-flex items-center justify-center min-h-[44px] min-w-[44px] text-[#212E61] bg-[#F7F8FA] border border-[#E6EAF0] rounded-xl hover:bg-[#EEF6F6] transition-colors"
                aria-label="Open Client Assessments Queue"
              >
                <Inbox size={18} />
                {pendingAssessments.length > 0 && (
                  <span className="absolute -top-1.5 -right-1.5 min-w-[20px] h-5 px-1 bg-[#212E61] text-[#CEA663] text-[11px] flex items-center justify-center rounded-full border-2 border-white font-bold tabular-nums">
                    {pendingAssessments.length}
                  </span>
                )}
              </Link>
            )}

            <button
              type="button"
              onClick={() => setIsNotifOpen(true)}
              className="relative inline-flex items-center justify-center min-h-[44px] min-w-[44px] text-[#212E61] bg-[#F7F8FA] border border-[#E6EAF0] rounded-xl hover:bg-[#EEF6F6] transition-colors cursor-pointer"
              aria-label="Open notifications"
            >
              <Bell size={18} />
              {combinedBadgeCount > 0 && (
                <span className="absolute -top-1.5 -right-1.5 min-w-[20px] h-5 px-1 bg-[#991B1B] text-white text-[11px] flex items-center justify-center rounded-full border-2 border-white font-semibold tabular-nums">
                  {combinedBadgeCount}
                </span>
              )}
            </button>

            <div className="hidden sm:flex items-center gap-2 pl-2 pr-3 py-1.5 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0]">
              <div className="w-7 h-7 rounded-full bg-[#212E61] text-[#CEA663] flex items-center justify-center text-xs font-bold shrink-0">
                {initials.slice(0, 2)}
              </div>
              <span className="text-xs font-bold text-[#212E61]">
                {shortBadgeLabel}
              </span>
            </div>
          </div>
        </header>

        <div className="flex-1 overflow-y-auto">
          <div className="max-w-7xl mx-auto w-full p-4 md:p-6 pb-24 md:pb-8">
            <EmergencyBroadcastBanner user={displayUser} />

            {children}
          </div>
        </div>

        {/* Mobile Bottom Navigation - Compact Thumb Friendly Bar (12px labels, >=44px targets) */}
        <nav
          aria-label="Mobile navigation"
          className="md:hidden fixed bottom-0 left-0 right-0 h-16 bg-white border-t border-[#E6EAF0] grid grid-cols-5 items-center px-1 z-40 shadow-[0_-4px_16px_rgba(33,46,97,0.06)]"
        >
          {menuItems.slice(0, 4).map((item: any) => {
            const stripQuery = (url: string) => url.split("?")[0];
            const isActive =
              location.pathname === stripQuery(item.path) ||
              (Array.isArray(item.matchPaths) &&
                item.matchPaths.some((p: string) => location.pathname === stripQuery(p))) ||
              (Array.isArray(item.subItems) &&
                item.subItems.some(
                  (sub: any) => location.pathname === stripQuery(sub.matchPath || sub.path)
                ));
            return (
              <Link
                key={item.path}
                to={item.path}
                className={cn(
                  "flex flex-col items-center justify-center gap-0.5 min-h-[44px] px-1 rounded-xl transition-colors min-w-0",
                  isActive ? "text-[#212E61] font-bold" : "text-[#667085]"
                )}
              >
                <item.icon size={18} />
                <span className="text-[12px] leading-tight truncate w-full text-center">
                  {item.mobileLabel || item.label.split(" ")[0]}
                </span>
              </Link>
            );
          })}
          <button
            type="button"
            onClick={() => setIsMobileSidebarOpen(true)}
            className="flex flex-col items-center justify-center gap-0.5 min-h-[44px] px-1 rounded-xl text-[#667085] cursor-pointer"
          >
            <Menu size={18} />
            <span className="text-[12px] leading-tight">More</span>
          </button>
        </nav>

        {/* Side Notification & Inbox Drawer */}
        <AnimatePresence>
          {isNotifOpen && (
            <>
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={() => setIsNotifOpen(false)}
                className="fixed inset-0 bg-[#212E61]/40 backdrop-blur-xs z-[100]"
              />
              <motion.div
                initial={{ x: "100%" }}
                animate={{ x: 0 }}
                exit={{ x: "100%" }}
                transition={{ type: "spring", damping: 28, stiffness: 260 }}
                className="fixed right-0 top-0 bottom-0 w-full max-w-sm bg-white shadow-2xl z-[101] flex flex-col border-l border-[#E6EAF0]"
              >
                <div className="p-5 bg-[#212E61] text-white flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="text-lg font-bold tracking-tight">
                      Care Notifications
                    </h3>
                    <p className="text-xs text-[#A3C7CF] mt-0.5">
                      Live care updates, assessments &amp; alerts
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

                <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-3 bg-[#F7F8FA]">
                  {isStaffOps && pendingAssessments.length > 0 && (
                    <Link
                      to={assessmentTargetRoute}
                      onClick={() => setIsNotifOpen(false)}
                      className="block p-4 bg-[#F7F0E4] rounded-xl border border-[#CEA663]/60 hover:border-[#212E61] transition-colors"
                    >
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#86602B]">
                          <ClipboardList size={15} />
                          Pending Client Assessments
                        </span>
                        <span className="px-2 py-0.5 rounded-full bg-[#212E61] text-[#CEA663] text-xs font-bold tabular-nums">
                          {pendingAssessments.length}
                        </span>
                      </div>
                      <p className="text-xs text-[#263044] leading-relaxed">
                        Latest: {pendingAssessments[0]?.clientName} ({pendingAssessments[0]?.serviceTierLabel || pendingAssessments[0]?.serviceTier}). Click to open review queue.
                      </p>
                    </Link>
                  )}

                  <div className="p-4 bg-white rounded-xl border border-[#E6EAF0]">
                    <div className="flex items-center gap-2 mb-1.5 text-[#212E61]">
                      <ShieldAlert size={16} />
                      <span className="text-xs font-semibold">
                        Care Quality Standard
                      </span>
                    </div>
                    <p className="text-sm text-[#667085] leading-relaxed">
                      Confirm hand hygiene and review the client&apos;s Daily Care Routine before beginning each visit.
                    </p>
                  </div>

                  {notifications.map((n: any) => (
                    <div
                      key={n.id}
                      className={cn(
                        "p-4 bg-white rounded-xl border transition-colors",
                        n.read
                          ? "border-[#E6EAF0] opacity-80"
                          : "border-[#212E61]/40"
                      )}
                    >
                      <div className="flex gap-3 min-w-0">
                        <div className="shrink-0 w-9 h-9 rounded-xl bg-[#EEF6F6] border border-[#E6EAF0] flex items-center justify-center text-[#212E61]">
                          <Info size={16} />
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between gap-2 mb-1">
                            <span className="text-xs font-semibold text-[#667085] truncate">
                              {n.type || "Update"}
                            </span>
                            <span className="text-xs text-[#667085] tabular-nums shrink-0">
                              {n.time || "Now"}
                            </span>
                          </div>
                          <h4 className="text-sm font-bold text-[#212E61] break-words mb-1">
                            {n.title}
                          </h4>
                          <p className="text-sm text-[#667085] leading-relaxed break-words">
                            {n.text}
                          </p>
                        </div>
                      </div>
                    </div>
                  ))}

                  {notifications.length === 0 && pendingAssessments.length === 0 && (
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
