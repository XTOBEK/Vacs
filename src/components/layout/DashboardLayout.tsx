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
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Search,
  Inbox,
  ArrowRight,
  ClipboardList,
  ShieldCheck,
  Mail,
  Headphones,
  KeyRound,
  UserCheck,
} from "lucide-react";
import { cn } from "../../lib/utils";
import { AccountPasswordModal } from "../auth/AccountPasswordModal";
import { getUserAssignedState, resolveCanonicalRole } from "../../lib/rbac";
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
import {
  getStaffApplicationRouteForRole,
  isNotificationVisibleToRole,
  normalizeNotificationRole,
  resolveSafeNotificationLink,
} from "../../lib/notificationRouting";

const toMs = (val: any): number => {
  if (!val) return 0;
  if (typeof val === "number") return val;
  if (typeof val === "string") {
    const parsed = Date.parse(val);
    return Number.isNaN(parsed) ? 0 : parsed;
  }
  if (typeof val?.toMillis === "function") return val.toMillis();
  if (typeof val?.seconds === "number") return val.seconds * 1000;
  return 0;
};

export default function DashboardLayout({
  user,
  onLogout,
  children,
  menuItems,
  supportPath,
  mobileQuickNav,
  hasCustomBottomNav = false,
}: any) {
  const location = useLocation();
  const navigate = useNavigate();
  const { clientEnrollments } = useVacsData();
  const [isNotifOpen, setIsNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState<any[]>([]);
  const [isSidebarExpanded, setIsSidebarExpanded] = useState(true);
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);
  const [isQuickFindOpen, setIsQuickFindOpen] = useState(false);
  const [isPasswordModalOpen, setIsPasswordModalOpen] = useState(false);
  const [headerQuery, setHeaderQuery] = useState("");
  const [collapsedSections, setCollapsedSections] = useState<Record<string, boolean> | null>(null);
  const [expandedSubMenus, setExpandedSubMenus] = useState<Record<string, boolean>>({});
  const quickFindInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setIsQuickFindOpen((prev) => !prev);
      } else if (e.key === "Escape") {
        setIsQuickFindOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    if (isQuickFindOpen) {
      setTimeout(() => quickFindInputRef.current?.focus(), 20);
    } else {
      setHeaderQuery("");
    }
  }, [isQuickFindOpen]);

  const displayUser = user;
  const isSuper =
    displayUser?.email?.toLowerCase().trim() === "princewill.iwuoha@gmail.com" ||
    displayUser?.isSuper === true;

  const normalizedRole = String(displayUser?.role || "").toUpperCase();
  const portalRole = normalizeNotificationRole(
    displayUser?.role,
    displayUser?.email,
    displayUser?.isSuper
  );
  const isAcademyHead = portalRole === "HM";
  // Only care operations leadership (Super Admin, Coordinator, RN, HR) receive
  // client care assessments and staff job applications. HM stays strictly Academy-scoped.
  const isCareOpsStaff =
    portalRole === "SUPERADMIN" ||
    portalRole === "COORDINATOR" ||
    portalRole === "RN" ||
    portalRole === "HR";
  const isStaffOps = isCareOpsStaff;

  const [pendingStaffList, setPendingStaffList] = useState<any[]>([]);

  useEffect(() => {
    if (!isCareOpsStaff) {
      setPendingStaffList([]);
      return;
    }
    let sqlApps: any[] = [];
    let fsApps: any[] = [];
    const syncStaffApps = () => {
      const merged = new Map<string, any>();
      for (const a of sqlApps) if (a?.id) merged.set(a.id, a);
      for (const a of fsApps) if (a?.id) merged.set(a.id, { ...(merged.get(a.id) || {}), ...a });
      const pending = Array.from(merged.values())
        .filter((a: any) => a.status === "PENDING" || a.status === "PENDING_REVIEW")
        .sort((a: any, b: any) => toMs(b.createdAt) - toMs(a.createdAt));
      setPendingStaffList(pending);
    };

    const fetchStaff = () => {
      fetch("/api/applications")
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          if (d && Array.isArray(d.applications)) {
            sqlApps = d.applications;
            syncStaffApps();
          }
        })
        .catch(() => {});
    };
    fetchStaff();
    const interval = setInterval(fetchStaff, 15000);
    const unsubApps = onSnapshot(
      collection(db, "applications"),
      (snap) => {
        fsApps = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        syncStaffApps();
      },
      () => {}
    );
    return () => {
      clearInterval(interval);
      unsubApps();
    };
  }, [isCareOpsStaff]);

  useEffect(() => {
    const uid = auth.currentUser?.uid || user?.uid;
    if (!uid && !isStaffOps) return;

    const notifCollection = collection(db, "notifications");
    const hasGlobalNotifRead =
      isSuper || normalizedRole === "RN" || normalizedRole === "HR";
    const isCoordinatorNotifScope = !isSuper && normalizedRole === "ADMIN";
    const branchId = String(displayUser?.branchId || "owerri").toLowerCase().trim();

    const mapSnapshotDocs = (docs: any[]) =>
      docs.map((d) => {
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
      });

    if (hasGlobalNotifRead) {
      const unsubscribe = onSnapshot(
        notifCollection,
        (snapshot) => {
          const list = mapSnapshotDocs(snapshot.docs)
            .filter((item) => isNotificationVisibleToRole(item, displayUser, isSuper))
            .sort((a, b) => toMs(b.createdAt) - toMs(a.createdAt))
            .slice(0, 15);
          setNotifications(list);
        },
        (err) => {
          console.warn("Notifications listener:", err.message);
        }
      );
      return () => unsubscribe();
    }

    const mergedById = new Map<string, any>();
    const flushMerged = () => {
      const list = Array.from(mergedById.values())
        .filter((item) => isNotificationVisibleToRole(item, displayUser, isSuper))
        .sort((a, b) => toMs(b.createdAt) - toMs(a.createdAt))
        .slice(0, 15);
      setNotifications(list);
    };

    const unsubs: Array<() => void> = [];
    if (uid) {
      unsubs.push(
        onSnapshot(
          query(notifCollection, where("userId", "==", uid)),
          (snapshot) => {
            for (const item of mapSnapshotDocs(snapshot.docs)) {
              mergedById.set(item.id, item);
            }
            flushMerged();
          },
          (err) => {
            console.warn("User notifications listener:", err.message);
          }
        )
      );
    }

    if (isAcademyHead) {
      unsubs.push(
        onSnapshot(
          query(notifCollection, where("targetRole", "in", ["HM", "HEAD_MASTER", "ACADEMY"])),
          (snapshot) => {
            for (const item of mapSnapshotDocs(snapshot.docs)) {
              mergedById.set(item.id, item);
            }
            flushMerged();
          },
          () => {}
        )
      );
    }

    if (isCoordinatorNotifScope && branchId) {
      unsubs.push(
        onSnapshot(
          query(notifCollection, where("branchId", "==", branchId)),
          (snapshot) => {
            for (const item of mapSnapshotDocs(snapshot.docs)) {
              mergedById.set(item.id, item);
            }
            flushMerged();
          },
          (err) => {
            console.warn("Branch notifications listener:", err.message);
          }
        )
      );
    }

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [user?.uid, isStaffOps, isSuper, isAcademyHead, normalizedRole, displayUser?.branchId]);

  const ackStorageKey = useMemo(
    () => `vacs_ack_alerts_${String(auth.currentUser?.uid || user?.uid || "guest")}`,
    [user?.uid]
  );

  const [ackedAlertIds, setAckedAlertIds] = useState<string[]>([]);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(ackStorageKey);
      const parsed = raw ? JSON.parse(raw) : [];
      setAckedAlertIds(Array.isArray(parsed) ? parsed.filter((x) => typeof x === "string") : []);
    } catch {
      setAckedAlertIds([]);
    }
  }, [ackStorageKey]);

  const ackedSet = useMemo(() => new Set(ackedAlertIds), [ackedAlertIds]);

  const persistAckedIds = (idsToAdd: string[]) => {
    if (idsToAdd.length === 0) return;
    setAckedAlertIds((prev) => {
      const merged = Array.from(new Set([...prev, ...idsToAdd])).slice(-300);
      try {
        localStorage.setItem(ackStorageKey, JSON.stringify(merged));
      } catch {
        // ignore storage quota errors
      }
      return merged;
    });
  };

  const handleMarkAllSynchronized = async () => {
    const unreadNotifs = notifications.filter((n: any) => !n.read);
    const pendingAssessmentIds = isCareOpsStaff
      ? pendingAssessments.map((e: any) => `assess:${e.id}`)
      : [];
    const pendingStaffIds = isCareOpsStaff
      ? pendingStaffList.map((s: any) => `staff:${s.id}`)
      : [];
    const allIdsToAck = [
      ...unreadNotifs.map((n: any) => `notif:${n.id}`),
      ...pendingAssessmentIds,
      ...pendingStaffIds,
    ];

    persistAckedIds(allIdsToAck);
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));

    if (unreadNotifs.length > 0) {
      const results = await Promise.allSettled(
        unreadNotifs.map((n: any) =>
          updateDoc(doc(db, "notifications", n.id), {
            read: true,
            synchronizedAt: new Date().toISOString(),
          })
        )
      );
      const rejected = results.filter((r) => r.status === "rejected");
      if (rejected.length > 0) {
        console.warn(`${rejected.length} notification(s) acknowledged locally.`);
      }
    }
  };

  const pendingAssessments = useMemo(
    () => clientEnrollments.filter((e) => isUnreadPendingStatus(e.status)),
    [clientEnrollments]
  );

  const unreadCount = useMemo(
    () =>
      notifications.filter((n: any) => !n.read && !ackedSet.has(`notif:${n.id}`)).length,
    [notifications, ackedSet]
  );
  const unackedAssessmentsCount = useMemo(
    () =>
      isCareOpsStaff
        ? pendingAssessments.filter((e: any) => !ackedSet.has(`assess:${e.id}`)).length
        : 0,
    [isCareOpsStaff, pendingAssessments, ackedSet]
  );
  const unackedStaffCount = useMemo(
    () =>
      isCareOpsStaff
        ? pendingStaffList.filter((s: any) => !ackedSet.has(`staff:${s.id}`)).length
        : 0,
    [isCareOpsStaff, pendingStaffList, ackedSet]
  );
  const rawBadgeTotal = unreadCount + unackedAssessmentsCount + unackedStaffCount;
  const combinedBadgeCount = Number.isFinite(rawBadgeTotal) && rawBadgeTotal > 0 ? rawBadgeTotal : 0;
  const formatBadgeCount = (count: number) => (count > 99 ? "99+" : String(Math.max(0, Math.floor(count))));

  const assessmentTargetRoute = useMemo(() => {
    const found = (menuItems || []).find(
      (item: any) =>
        item.path?.includes("/assessments") ||
        item.path?.includes("/enrollments") ||
        item.path?.includes("/applicants")
    );
    return found?.path || (menuItems?.[0]?.path ?? "/");
  }, [menuItems]);

  const messagesRoute = useMemo(() => {
    const found = (menuItems || []).find(
      (item: any) =>
        item.path?.includes("/cliq") ||
        item.path?.includes("/messages")
    );
    return found?.path || null;
  }, [menuItems]);

  const searchResults = useMemo(() => {
    const q = headerQuery.trim().toLowerCase();
    const allNav: Array<{
      id: string;
      label: string;
      meta: string;
      path: string;
      keywords: string;
    }> = [];

    for (const m of menuItems || []) {
      allNav.push({
        id: `nav-${m.path}`,
        label: m.label,
        meta: m.section || "Main Menu",
        path: m.path,
        keywords: String(m.keywords || "").toLowerCase(),
      });
      if (Array.isArray(m.subItems)) {
        for (const sub of m.subItems) {
          allNav.push({
            id: `sub-${sub.path}`,
            label: `${m.label}: ${sub.label}`,
            meta: m.section || m.label || "Submenu",
            path: sub.path,
            keywords: `${String(m.keywords || "")} ${String(sub.label || "")}`.toLowerCase(),
          });
        }
      }
    }

    allNav.push({
      id: "action-password-security",
      label: "Change or Reset Password",
      meta: "Account Security",
      path: "__OPEN_PASSWORD_MODAL__",
      keywords: "password change reset security login credentials",
    });

    if (!q) {
      return allNav;
    }

    const navMatches = allNav
      .filter(
        (m) =>
          String(m.label || "").toLowerCase().includes(q) ||
          String(m.meta || "").toLowerCase().includes(q) ||
          m.keywords.includes(q)
      )
      .slice(0, 10);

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
            label: e.clientName || "Client Care Assessment",
            meta: `${e.serviceTierLabel || e.serviceTier} · ${e.status}`,
            path: assessmentTargetRoute,
          }))
      : [];

    return [...navMatches, ...enrollmentMatches].slice(0, 12);
  }, [headerQuery, menuItems, clientEnrollments, isStaffOps, assessmentTargetRoute]);

  const activeSectionName = useMemo(() => {
    const stripQuery = (url: string) => url.split("?")[0];
    const active = (menuItems || []).find((item: any) => {
      if (location.pathname === stripQuery(item.path)) return true;
      if (
        Array.isArray(item.matchPaths) &&
        item.matchPaths.some((p: string) => location.pathname === stripQuery(p))
      ) {
        return true;
      }
      if (
        Array.isArray(item.subItems) &&
        item.subItems.some((sub: any) => location.pathname === stripQuery(sub.matchPath || sub.path))
      ) {
        return true;
      }
      return false;
    });
    return active?.section || "";
  }, [menuItems, location.pathname]);

  const sectionMeta = useMemo(() => {
    const map: Record<string, { badgeSum: number }> = {};
    for (const item of menuItems || []) {
      const sec = String(item.section || "");
      if (!sec) continue;
      if (!map[sec]) map[sec] = { badgeSum: 0 };
      if (typeof item.badgeCount === "number" && Number.isFinite(item.badgeCount) && item.badgeCount > 0) {
        map[sec].badgeSum += Math.floor(item.badgeCount);
      }
    }
    return map;
  }, [menuItems]);

  const sectionNames = useMemo(() => Object.keys(sectionMeta), [sectionMeta]);

  const orderedMenuItems = useMemo(() => {
    const unsectioned: any[] = [];
    const bySection = new Map<string, any[]>();
    for (const item of menuItems || []) {
      const sec = String(item.section || "");
      if (!sec) {
        unsectioned.push(item);
        continue;
      }
      if (!bySection.has(sec)) {
        bySection.set(sec, []);
      }
      bySection.get(sec)!.push(item);
    }
    const grouped: any[] = [...unsectioned];
    for (const items of bySection.values()) {
      grouped.push(...items);
    }
    return grouped;
  }, [menuItems]);

  const effectiveCollapsedSections = useMemo(() => {
    if (collapsedSections !== null) return collapsedSections;
    // Default to clean dropdown accordion when sidebar has 3+ categories
    if (sectionNames.length >= 3) {
      const initial: Record<string, boolean> = {};
      for (const sec of sectionNames) {
        initial[sec] = sec !== activeSectionName;
      }
      return initial;
    }
    return {};
  }, [collapsedSections, sectionNames, activeSectionName]);

  const prevActiveSectionRef = useRef<string>(activeSectionName);
  useEffect(() => {
    if (activeSectionName && prevActiveSectionRef.current !== activeSectionName) {
      setCollapsedSections((prev) => {
        if (prev === null) return null;
        return prev[activeSectionName] ? { ...prev, [activeSectionName]: false } : prev;
      });
    }
    prevActiveSectionRef.current = activeSectionName;
  }, [activeSectionName]);

  const toggleSection = (sectionName: string) => {
    if (!sectionName) return;
    setCollapsedSections((prev) => {
      const base = prev !== null ? prev : effectiveCollapsedSections;
      return {
        ...base,
        [sectionName]: !base[sectionName],
      };
    });
  };

  const toggleSubMenu = (itemPath: string) => {
    setExpandedSubMenus((prev) => ({
      ...prev,
      [itemPath]: prev[itemPath] === undefined ? false : !prev[itemPath],
    }));
  };

  if (!displayUser) return null;

  const canonicalRole = resolveCanonicalRole(displayUser);
  const assignedState = getUserAssignedState(displayUser);

  const canonicalRoleLabel = isSuper
    ? "Super Admin"
    : canonicalRole === "HM"
    ? "Head of Academy"
    : canonicalRole === "STATE_COORDINATOR"
    ? `State Coordinator · ${assignedState}`
    : canonicalRole === "HR"
    ? "HR & Payroll Manager"
    : canonicalRole === "RN"
    ? "Registered Nurse (RN)"
    : normalizedRole === "ACADEMY_STUDENT"
    ? "Academy Student"
    : canonicalRole === "CAREGIVER"
    ? displayUser.rank || "Caregiver"
    : canonicalRole === "FAMILY_CARE_MANAGER"
    ? "Family Care Manager"
    : canonicalRole === "CARE_RECIPIENT"
    ? "Care Recipient"
    : "Team Member";

  const rawProfileName = String(
    displayUser.full_name || displayUser.fullName || displayUser.displayName || ""
  ).trim();
  const fullNameText = rawProfileName || canonicalRoleLabel;
  const initials =
    fullNameText
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((n: string) => n[0])
      .join("")
      .toUpperCase() || "V";

  const greetingSubject = rawProfileName
    ? rawProfileName.split(/\s+/)[0]
    : canonicalRoleLabel;

  const shortBadgeLabel = rawProfileName || canonicalRoleLabel;

  const sidebarRoleTitle = isSuper
    ? "SUPER ADMIN"
    : canonicalRole === "RN"
    ? "RN PORTAL"
    : canonicalRole === "STATE_COORDINATOR"
    ? "STATE COORDINATOR"
    : canonicalRole === "HM"
    ? "HEAD OF ACADEMY"
    : canonicalRole === "HR"
    ? "HR & FINANCE"
    : canonicalRole === "CAREGIVER"
    ? "CAREGIVER PORTAL"
    : canonicalRole === "FAMILY_CARE_MANAGER"
    ? "FAMILY CARE MANAGER"
    : canonicalRole === "CARE_RECIPIENT"
    ? "CLIENT PORTAL"
    : normalizedRole === "ACADEMY_STUDENT"
    ? "STUDENT PORTAL"
    : "VACS PORTAL";

  const sidebarRoleSubtitle = isSuper
    ? "Organization Oversight"
    : canonicalRole === "RN"
    ? "Registered Nurse"
    : canonicalRole === "STATE_COORDINATOR"
    ? assignedState
    : canonicalRole === "HM"
    ? "Academy Operations"
    : canonicalRole === "HR"
    ? "Staff, Billing & Routing"
    : displayUser.rank || canonicalRoleLabel;

  return (
    <div className="flex h-dvh bg-[#F7F8FA] text-[#263044] overflow-hidden font-sans">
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
          "fixed md:static inset-y-0 left-0 bg-[#212E61] text-white flex flex-col shrink-0 transition-transform md:transition-all duration-200 z-50 border-r border-white/10",
          isMobileSidebarOpen
            ? "w-[84vw] max-w-xs translate-x-0"
            : "w-[84vw] max-w-xs -translate-x-full md:translate-x-0",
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

        {/* Portal Role Identity Banner */}
        <div
          className={cn(
            "px-3 pt-3 pb-1 shrink-0",
            isSidebarExpanded ? "block md:hidden lg:block" : "hidden"
          )}
        >
          <div className="flex items-center gap-2.5 px-3 py-2 rounded-xl bg-white/8 border border-[#CEA663]/35">
            <div className="w-7 h-7 rounded-lg bg-[#CEA663]/20 text-[#CEA663] flex items-center justify-center shrink-0">
              <ShieldCheck size={15} />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-extrabold tracking-wider uppercase text-[#CEA663] truncate">
                {sidebarRoleTitle}
              </p>
              <p className="text-[11px] font-medium text-[#A3C7CF] truncate">
                {sidebarRoleSubtitle}
              </p>
            </div>
          </div>
        </div>

        <nav className="flex-1 py-3 px-2.5 lg:px-3 space-y-1 overflow-y-auto">
          {orderedMenuItems.map((item: any, idx: number) => {
            const prevSection = idx > 0 ? orderedMenuItems[idx - 1]?.section : undefined;
            const showSectionHeader =
              Boolean(item.section) && item.section !== prevSection;

            const stripQuery = (url: string) => url.split("?")[0];
            const hasSubItems = Array.isArray(item.subItems) && item.subItems.length > 0;
            const hasQuerySubItems =
              hasSubItems &&
              item.subItems.some((sub: any) => String(sub.path || "").includes("?"));
            const matchesCustomPaths =
              Array.isArray(item.matchPaths) &&
              item.matchPaths.some((p: string) => location.pathname === stripQuery(p));
            const matchesPath =
              location.pathname === stripQuery(item.path) || matchesCustomPaths;
            const isChildActive =
              hasSubItems &&
              (item.subItems.some(
                (sub: any) => location.pathname === stripQuery(sub.matchPath || sub.path)
              ) ||
                (hasQuerySubItems && matchesPath));
            const isExactActive =
              matchesPath && !(hasQuerySubItems && isSidebarExpanded);
            const isActiveCollapsed = isExactActive || (isChildActive && !isSidebarExpanded);
            const badgeCount =
              typeof item.badgeCount === "number" && item.badgeCount > 0
                ? item.badgeCount
                : 0;

            const sectionKey = String(item.section || "");
            const isSectionCollapsed =
              Boolean(sectionKey) && Boolean(effectiveCollapsedSections[sectionKey]);
            const isSectionActive = Boolean(sectionKey) && activeSectionName === sectionKey;
            const secStats = sectionKey ? sectionMeta[sectionKey] : undefined;
            const isSubMenuOpen =
              hasSubItems &&
              (expandedSubMenus[item.path] !== undefined
                ? expandedSubMenus[item.path]
                : matchesPath || isChildActive);

            return (
              <div key={item.path} className="space-y-1">
                {showSectionHeader && (
                  <button
                    type="button"
                    aria-expanded={!isSectionCollapsed}
                    onClick={() => toggleSection(sectionKey)}
                    className={cn(
                      "w-full mt-2 px-3 py-2 rounded-xl flex items-center justify-between gap-2 text-[11px] font-bold uppercase tracking-wider transition-colors cursor-pointer",
                      isSectionActive
                        ? "bg-white/10 text-[#CEA663]"
                        : isSectionCollapsed
                        ? "text-[#A3C7CF]/90 hover:bg-white/8 hover:text-white"
                        : "text-[#A3C7CF] hover:bg-white/8 hover:text-white",
                      isSidebarExpanded ? "flex md:hidden lg:flex" : "hidden"
                    )}
                  >
                    <span className="truncate">{item.section}</span>
                    <span className="flex items-center gap-1.5 shrink-0">
                      {isSectionCollapsed && (secStats?.badgeSum || 0) > 0 && (
                        <span
                          title={`${secStats?.badgeSum} item(s) need attention`}
                          className="min-w-[18px] h-[18px] px-1 rounded-full bg-[#CEA663] text-[#212E61] text-[10px] font-extrabold flex items-center justify-center tabular-nums"
                        >
                          {formatBadgeCount(secStats?.badgeSum || 0)}
                        </span>
                      )}
                      {isSectionCollapsed ? (
                        <ChevronRight size={14} className="shrink-0 opacity-85" />
                      ) : (
                        <ChevronDown size={14} className="shrink-0 opacity-85" />
                      )}
                    </span>
                  </button>
                )}
                {showSectionHeader && !isSidebarExpanded && (
                  <div className="my-2 border-t border-white/10" />
                )}

                {(!isSectionCollapsed || !isSidebarExpanded) && (
                  <div className="flex items-center gap-1">
                    <Link
                      to={item.path}
                      onClick={() => {
                        if (hasSubItems) {
                          setExpandedSubMenus((prev) => ({
                            ...prev,
                            [item.path]: true,
                          }));
                        }
                        setIsMobileSidebarOpen(false);
                      }}
                      title={item.label}
                      className={cn(
                        "relative flex-1 flex items-center justify-between gap-2.5 px-3 py-2.5 min-h-[42px] rounded-xl text-sm font-medium transition-colors min-w-0",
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
                          {formatBadgeCount(badgeCount)}
                        </span>
                      )}
                    </Link>

                    {hasSubItems && (
                      <button
                        type="button"
                        aria-expanded={isSubMenuOpen}
                        onClick={() => toggleSubMenu(item.path)}
                        aria-label={isSubMenuOpen ? `Collapse ${item.label}` : `Expand ${item.label}`}
                        className={cn(
                          "h-[42px] w-9 shrink-0 rounded-xl items-center justify-center text-[#A3C7CF] hover:text-white hover:bg-white/10 transition-colors cursor-pointer",
                          isSidebarExpanded ? "inline-flex md:hidden lg:inline-flex" : "hidden"
                        )}
                      >
                        {isSubMenuOpen ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
                      </button>
                    )}
                  </div>
                )}

                {hasSubItems && isSubMenuOpen && !isSectionCollapsed && (
                  <div
                    className={cn(
                      "space-y-1 pl-4 ml-4 border-l border-white/15",
                      isSidebarExpanded ? "block md:hidden lg:block" : "hidden"
                    )}
                  >
                    {item.subItems.map((sub: any, subIdx: number) => {
                      const targetHref = sub.matchPath || sub.path;
                      const currentTab = new URLSearchParams(location.search).get("tab");
                      const subUrlTab = targetHref.includes("?")
                        ? new URLSearchParams(targetHref.split("?")[1]).get("tab")
                        : null;
                      const subActive = targetHref.includes("?")
                        ? location.pathname === stripQuery(targetHref) &&
                          (currentTab
                            ? currentTab === subUrlTab
                            : subIdx === 0)
                        : location.pathname === stripQuery(targetHref);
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

        <div className="p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] border-t border-white/15 shrink-0 space-y-2.5">
          {supportPath && (
            <Link
              to={supportPath}
              onClick={() => setIsMobileSidebarOpen(false)}
              className={cn(
                "flex items-center justify-between gap-2.5 p-3 rounded-xl bg-white/10 hover:bg-white/15 border border-[#CEA663]/35 transition-colors",
                isSidebarExpanded ? "flex md:hidden lg:flex" : "hidden"
              )}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-lg bg-[#CEA663]/20 text-[#CEA663] flex items-center justify-center shrink-0">
                  <Headphones size={16} />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-bold text-white truncate">Need assistance?</p>
                  <p className="text-[11px] text-[#A3C7CF] truncate">Contact VACS support</p>
                </div>
              </div>
              <ChevronRight size={15} className="text-[#CEA663] shrink-0" />
            </Link>
          )}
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
                  {canonicalRoleLabel}
                </p>
              </div>
            </div>
            {(() => {
              const adminProfileRoute = location.pathname.startsWith("/admin/superadmin")
                ? "/admin/superadmin/profile"
                : location.pathname.startsWith("/admin/coordinator")
                ? "/admin/coordinator/profile"
                : location.pathname.startsWith("/admin/hr")
                ? "/admin/hr/profile"
                : location.pathname.startsWith("/admin/rm")
                ? "/admin/rm/profile"
                : location.pathname.startsWith("/admin/rn")
                ? "/admin/rn/profile"
                : location.pathname.startsWith("/admin/hm")
                ? "/admin/hm/profile"
                : portalRole === "SUPERADMIN"
                ? "/admin/superadmin/profile"
                : portalRole === "COORDINATOR"
                ? "/admin/coordinator/profile"
                : portalRole === "HR"
                ? "/admin/hr/profile"
                : portalRole === "RN"
                ? "/admin/rm/profile"
                : portalRole === "HM"
                ? "/admin/hm/profile"
                : null;
              if (!adminProfileRoute) return null;
              return (
                <Link
                  to={adminProfileRoute}
                  onClick={() => setIsMobileSidebarOpen(false)}
                  className={cn(
                    "w-full mt-3 min-h-[38px] px-2.5 rounded-lg text-xs font-semibold text-[#E6EAF0] hover:text-white hover:bg-white/10 flex items-center gap-2 transition-colors",
                    isSidebarExpanded
                      ? "justify-start md:justify-center lg:justify-start"
                      : "justify-center"
                  )}
                  title="My Profile & Resume"
                >
                  <UserCheck size={15} className="shrink-0 text-[#A3C7CF]" />
                  <span
                    className={cn(
                      isSidebarExpanded ? "inline md:hidden lg:inline" : "hidden"
                    )}
                  >
                    My Profile &amp; Resume
                  </span>
                </Link>
              );
            })()}
            <button
              type="button"
              onClick={() => {
                setIsMobileSidebarOpen(false);
                setIsPasswordModalOpen(true);
              }}
              className={cn(
                "w-full mt-3 min-h-[38px] px-2.5 rounded-lg text-xs font-semibold text-[#E6EAF0] hover:text-white hover:bg-white/10 flex items-center gap-2 transition-colors cursor-pointer",
                isSidebarExpanded
                  ? "justify-start md:justify-center lg:justify-start"
                  : "justify-center"
              )}
              title="Change or Reset Password"
            >
              <KeyRound size={15} className="shrink-0 text-[#CEA663]" />
              <span
                className={cn(
                  isSidebarExpanded ? "inline md:hidden lg:inline" : "hidden"
                )}
              >
                Password &amp; Reset
              </span>
            </button>
            <button
              type="button"
              onClick={() => onLogout()}
              className={cn(
                "w-full mt-1.5 min-h-[40px] px-2.5 rounded-lg text-xs font-semibold text-[#E6EAF0] hover:text-white hover:bg-white/10 flex items-center gap-2 transition-colors cursor-pointer",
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
        <header className="h-16 bg-white border-b border-[#E6EAF0] flex items-center justify-between gap-2 sm:gap-3 px-2.5 sm:px-4 md:px-6 shrink-0 z-20">
          <div className="flex items-center gap-1.5 sm:gap-3 min-w-0 flex-1">
            <button
              type="button"
              onClick={() => setIsMobileSidebarOpen(true)}
              className="md:hidden inline-flex items-center justify-center min-h-[44px] min-w-[44px] rounded-xl text-[#212E61] hover:bg-[#F7F8FA] shrink-0"
              aria-label="Open navigation menu"
            >
              <Menu size={20} />
            </button>

            <h1 className="text-sm sm:text-lg font-bold text-[#212E61] tracking-tight truncate min-w-0">
              <span className="sm:hidden">{greetingSubject}</span>
              <span className="hidden sm:inline">Welcome back, {greetingSubject}!</span>
            </h1>

            {/* Quick Find Trigger (Compact icon on < lg, full bar on lg+) */}
            <button
              type="button"
              onClick={() => setIsQuickFindOpen(true)}
              className="hidden lg:inline-flex items-center justify-between gap-3 h-10 px-3.5 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] hover:border-[#212E61] text-xs text-[#667085] transition-colors cursor-pointer min-w-[210px] xl:min-w-[260px] ml-2"
            >
              <span className="inline-flex items-center gap-2 truncate">
                <Search size={14} className="text-[#212E61] shrink-0" />
                <span>Jump to any page or task...</span>
              </span>
              <kbd className="inline-block px-1.5 py-0.5 text-[10px] font-bold text-[#212E61] bg-white border border-[#E6EAF0] rounded">
                Ctrl+K
              </kbd>
            </button>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setIsQuickFindOpen(true)}
              aria-label="Quick find page"
              className="lg:hidden inline-flex items-center justify-center min-h-[44px] min-w-[44px] text-[#212E61] bg-[#F7F8FA] border border-[#E6EAF0] rounded-xl hover:bg-[#EEF6F6] transition-colors cursor-pointer"
            >
              <Search size={18} />
            </button>

            <div className="hidden xl:block">
              <WatLiveClockBadge compact />
            </div>

            {isStaffOps && (
              <Link
                to={assessmentTargetRoute}
                title="Pending Client Care Assessments"
                className="relative inline-flex items-center justify-center min-h-[44px] min-w-[44px] text-[#212E61] bg-[#F7F8FA] border border-[#E6EAF0] rounded-xl hover:bg-[#EEF6F6] transition-colors"
                aria-label="Open Client Care Assessments Queue"
              >
                <Inbox size={18} />
                {pendingAssessments.length > 0 && (
                  <span className="absolute -top-1.5 -right-1.5 min-w-[20px] h-5 px-1 bg-[#212E61] text-[#CEA663] text-[11px] flex items-center justify-center rounded-full border-2 border-white font-bold tabular-nums">
                    {formatBadgeCount(pendingAssessments.length)}
                  </span>
                )}
              </Link>
            )}

            {messagesRoute && (
              <Link
                to={messagesRoute}
                title="Messages & Team Cliq"
                aria-label="Open messages and team chat"
                className="relative inline-flex items-center justify-center min-h-[44px] min-w-[44px] text-[#212E61] bg-[#F7F8FA] border border-[#E6EAF0] rounded-xl hover:bg-[#EEF6F6] transition-colors"
              >
                <Mail size={18} />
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
                  {formatBadgeCount(combinedBadgeCount)}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setIsPasswordModalOpen(true)}
              title={`${shortBadgeLabel} — Change or Reset Password`}
              aria-label="Account and password settings"
              className="hidden sm:flex items-center gap-2.5 p-1.5 xl:pl-2 xl:pr-3 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] hover:border-[#212E61] transition-colors cursor-pointer text-left shrink-0"
            >
              <div className="w-8 h-8 rounded-full bg-[#212E61] text-[#CEA663] flex items-center justify-center text-xs font-bold shrink-0">
                {initials.slice(0, 2)}
              </div>
              <div className="hidden xl:block leading-tight min-w-0">
                <p className="text-xs font-bold text-[#212E61] truncate max-w-[150px]">
                  {shortBadgeLabel}
                </p>
                <p className="text-[10px] font-medium text-[#667085] truncate max-w-[150px]">
                  {canonicalRoleLabel}
                </p>
              </div>
            </button>
          </div>
        </header>

        <div className="flex-1 overflow-y-auto overscroll-contain">
          <div
            className={cn(
              "max-w-7xl mx-auto w-full p-3.5 sm:p-4 md:p-6",
              hasCustomBottomNav || (Array.isArray(mobileQuickNav) && mobileQuickNav.length > 0)
                ? "pb-[calc(5.25rem+env(safe-area-inset-bottom))] md:pb-8"
                : "pb-[max(2rem,env(safe-area-inset-bottom))]"
            )}
          >
            <EmergencyBroadcastBanner user={displayUser} />

            {children}
          </div>
        </div>

        {/* Mobile Bottom Navigation Bar (when mobileQuickNav is provided) */}
        {Array.isArray(mobileQuickNav) && mobileQuickNav.length > 0 && (
          <nav
            aria-label="Mobile quick navigation"
            className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-white border-t border-[#E6EAF0] px-1 pt-1.5 pb-[max(0.375rem,env(safe-area-inset-bottom))] grid grid-cols-5 items-center shadow-lg"
          >
            {mobileQuickNav.slice(0, 4).map((navItem: any) => {
              const NavIcon = navItem.icon;
              const isActive = location.pathname === navItem.path;
              return (
                <Link
                  key={navItem.path}
                  to={navItem.path}
                  className={cn(
                    "flex flex-col items-center justify-center gap-0.5 min-h-[44px] px-1 py-1 rounded-xl text-[11px] font-semibold transition-colors min-w-0",
                    isActive ? "text-[#212E61] font-bold" : "text-[#667085]"
                  )}
                >
                  <NavIcon size={18} className={isActive ? "text-[#CEA663]" : "text-[#667085]"} />
                  <span className="truncate max-w-full">{navItem.label}</span>
                </Link>
              );
            })}
            <button
              type="button"
              onClick={() => setIsMobileSidebarOpen(true)}
              className="flex flex-col items-center justify-center gap-0.5 min-h-[44px] px-1 py-1 rounded-xl text-[11px] font-semibold text-[#667085] cursor-pointer min-w-0"
            >
              <Menu size={18} />
              <span className="truncate max-w-full">More</span>
            </button>
          </nav>
        )}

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
                      {isAcademyHead ? "Academy Notifications" : "Care Notifications"}
                    </h3>
                    <p className="text-xs text-[#A3C7CF] mt-0.5">
                      {isAcademyHead
                        ? "Live student, course, exam & certificate updates"
                        : "Live care updates, assessments & alerts"}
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
                          Pending Client Care Assessments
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

                  {isCareOpsStaff && pendingStaffList.length > 0 && (
                    <div className="space-y-2">
                      {pendingStaffList.map((app: any) => {
                        const targetHref =
                          getStaffApplicationRouteForRole(portalRole, app.id) ||
                          assessmentTargetRoute;
                        return (
                          <Link
                            key={app.id}
                            to={targetHref}
                            onClick={() => setIsNotifOpen(false)}
                            className="block p-3.5 bg-[#FEF3C7]/40 hover:bg-[#FEF3C7]/70 rounded-xl border border-[#FDE68A] transition-colors"
                          >
                            <div className="flex items-center justify-between gap-2 mb-1">
                              <span className="text-[11px] font-bold text-[#92400E] uppercase tracking-wider">
                                New Staff Application
                              </span>
                              <span className="text-[11px] text-[#92400E] font-semibold">
                                Needs Review
                              </span>
                            </div>
                            <p className="text-sm font-bold text-[#212E61]">
                              {app.fullName}
                            </p>
                            <p className="text-xs text-[#475569] mt-0.5">
                              {app.rankLabel || app.requestedRank} · {app.dispatchedBy || "Owerri Hub"}
                            </p>
                          </Link>
                        );
                      })}
                    </div>
                  )}

                  {notifications.map((n: any) => {
                    const safeLink = resolveSafeNotificationLink(n, displayUser, isSuper);
                    return (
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
                            {safeLink && (
                              <Link
                                to={safeLink}
                                onClick={() => setIsNotifOpen(false)}
                                className="inline-flex items-center gap-1 mt-2 text-xs font-bold text-[#212E61] hover:underline"
                              >
                                <span>Open in my portal</span>
                                <ArrowRight size={13} />
                              </Link>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}

                  {notifications.length === 0 && pendingAssessments.length === 0 && pendingStaffList.length === 0 && (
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

                <div className="p-4 pb-[max(1rem,env(safe-area-inset-bottom))] bg-white border-t border-[#E2E8F0]">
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

        {/* Quick Find Navigation Modal (Ctrl+K) */}
        <AnimatePresence>
          {isQuickFindOpen && (
            <>
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={() => setIsQuickFindOpen(false)}
                className="fixed inset-0 bg-[#212E61]/45 backdrop-blur-xs z-[110]"
              />
              <motion.div
                initial={{ opacity: 0, y: -12, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -12, scale: 0.98 }}
                transition={{ duration: 0.16 }}
                role="dialog"
                aria-modal="true"
                aria-label="Jump to any page or task"
                className="fixed inset-x-3 top-14 sm:top-16 sm:inset-x-auto sm:left-1/2 sm:-translate-x-1/2 sm:w-full sm:max-w-lg max-h-[calc(100dvh-4.5rem)] flex flex-col bg-white rounded-2xl border border-[#E6EAF0] shadow-2xl z-[111] overflow-hidden"
              >
                <div className="flex items-center gap-2 sm:gap-3 px-3 sm:px-4 py-2.5 sm:py-3.5 border-b border-[#E6EAF0] bg-[#F7F8FA] shrink-0">
                  <Search size={18} className="text-[#212E61] shrink-0" />
                  <input
                    ref={quickFindInputRef}
                    type="text"
                    value={headerQuery}
                    onChange={(e) => setHeaderQuery(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && searchResults.length > 0) {
                        e.preventDefault();
                        if (searchResults[0].path === "__OPEN_PASSWORD_MODAL__") {
                          setIsPasswordModalOpen(true);
                        } else {
                          navigate(searchResults[0].path);
                        }
                        setIsQuickFindOpen(false);
                      }
                    }}
                    placeholder="Type a page or task..."
                    className="flex-1 min-w-0 bg-transparent text-sm text-[#263044] placeholder:text-[#667085] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setIsQuickFindOpen(false)}
                    aria-label="Close quick find"
                    className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg text-[#667085] hover:bg-[#E6EAF0]/60 hover:text-[#212E61] cursor-pointer shrink-0"
                  >
                    <X size={18} />
                  </button>
                </div>

                <div className="flex-1 overflow-y-auto p-2.5 space-y-1">
                  <div className="px-2.5 py-1.5 flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-[#667085]">
                    <span>
                      {headerQuery.trim()
                        ? `Matching Pages & Records (${searchResults.length})`
                        : "Quick Jump"}
                    </span>
                    <span className="hidden sm:inline font-semibold normal-case text-[#667085]">
                      Press Enter to open top match
                    </span>
                  </div>

                  {searchResults.length > 0 ? (
                    searchResults.map((res: any, idx: number) => (
                      <button
                        key={res.id}
                        type="button"
                        onClick={() => {
                          if (res.path === "__OPEN_PASSWORD_MODAL__") {
                            setIsPasswordModalOpen(true);
                          } else {
                            navigate(res.path);
                          }
                          setIsQuickFindOpen(false);
                        }}
                        className={cn(
                          "w-full flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl text-left transition-colors cursor-pointer",
                          idx === 0 && headerQuery.trim()
                            ? "bg-[#EEF6F6] border border-[#A3C7CF] text-[#212E61]"
                            : "hover:bg-[#F7F8FA] text-[#263044]"
                        )}
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-[#212E61] truncate">
                            {res.label}
                          </p>
                          <p className="text-xs text-[#667085] truncate">
                            {res.meta}
                          </p>
                        </div>
                        <ArrowRight size={15} className="text-[#667085] shrink-0" />
                      </button>
                    ))
                  ) : (
                    <div className="py-10 px-4 text-center">
                      <p className="text-sm font-semibold text-[#263044]">
                        No matching page or assessment found
                      </p>
                      <p className="text-xs text-[#667085] mt-1">
                        Try searching for intake, assessments, clients, scheduling, care log, or payroll.
                      </p>
                    </div>
                  )}
                </div>
              </motion.div>
            </>
          )}
        </AnimatePresence>

        <AccountPasswordModal
          isOpen={isPasswordModalOpen}
          user={displayUser}
          onClose={() => setIsPasswordModalOpen(false)}
        />
      </main>
    </div>
  );
}
