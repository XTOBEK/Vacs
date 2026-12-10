import React, { useState, useEffect, useRef } from "react";
import { Link, useLocation } from "react-router-dom";
import { AnimatePresence, motion } from "motion/react";
import {
  Menu,
  X,
  ChevronDown,
  ChevronRight,
  User,
  Phone,
  Home,
  UserCheck,
  Building2,
  ClipboardList,
  Users,
  PhoneCall,
  ShieldCheck,
  ArrowRight,
  GraduationCap,
} from "lucide-react";
import { Button } from "../ui/Button";
import { db, auth, handleFirestoreError, OperationType } from "../../lib/firebase";
import { doc, onSnapshot } from "firebase/firestore";
import Logo from "../ui/Logo";
import SiteFooter from "./SiteFooter";
import vacsNurseHeroImg from "../../assets/images/vacs_nurse_hero_1796387873384.jpg";
import { sanitizeCmsBranding, sanitizeCmsContact } from "../../lib/cmsDefaults";

interface MainLayoutProps {
  children: React.ReactNode;
}

export default function MainLayout({ children }: MainLayoutProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [openDesktopDropdown, setOpenDesktopDropdown] = useState<string | null>(null);
  const [openMobileSub, setOpenMobileSub] = useState<string | null>(null);
  const [cmsBranding, setCmsBranding] = useState<any>(null);
  const [cmsContact, setCmsContact] = useState<any>(null);
  const [user, setUser] = useState<any>(null);

  const location = useLocation();
  const headerRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const unsub = auth.onAuthStateChanged((u) => setUser(u));
    return unsub;
  }, []);

  useEffect(() => {
    const unsubBranding = onSnapshot(
      doc(db, "cms", "branding"),
      (snap) => {
        if (snap.exists()) setCmsBranding(snap.data());
      },
      (error) => {
        handleFirestoreError(error, OperationType.GET, "cms/branding");
      }
    );
    const unsubContact = onSnapshot(
      doc(db, "cms", "contact"),
      (snap) => {
        if (snap.exists()) setCmsContact(snap.data());
      },
      (error) => {
        handleFirestoreError(error, OperationType.GET, "cms/contact");
      }
    );
    return () => {
      unsubBranding();
      unsubContact();
    };
  }, []);

  // Close drawer and dropdowns whenever navigation succeeds
  useEffect(() => {
    setMobileMenuOpen(false);
    setOpenDesktopDropdown(null);
    setOpenMobileSub(null);
  }, [location.pathname, location.search]);

  // Prevent background scrolling when mobile drawer is open
  useEffect(() => {
    if (mobileMenuOpen) {
      const prevOverflow = document.body.style.overflow;
      document.body.style.overflow = "hidden";
      return () => {
        document.body.style.overflow = prevOverflow;
      };
    }
    return undefined;
  }, [mobileMenuOpen]);

  // Support Escape key and outside click to close dropdowns / mobile drawer
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpenDesktopDropdown(null);
        setMobileMenuOpen(false);
      }
    };

    const handleClickOutside = (e: MouseEvent) => {
      if (headerRef.current && !headerRef.current.contains(e.target as Node)) {
        setOpenDesktopDropdown(null);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    document.addEventListener("mousedown", handleClickOutside);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, []);

  const isSuperUser =
    user?.email?.toLowerCase().trim() === "princewill.iwuoha@gmail.com";

  const cleanBranding = sanitizeCmsBranding(cmsBranding);
  const cleanContact = sanitizeCmsContact(cmsContact);

  const isRouteActive = (path: string) => {
    if (path === "/") return location.pathname === "/";
    return location.pathname === path || location.pathname.startsWith(`${path}/`);
  };

  const carePlanSubLinks = [
    { name: "Care Plans & Rates", path: "/plans" },
    { name: "Care Overview", path: "/plan" },
    { name: "Start Care Assessment", path: "/enroll" },
  ];

  const portalSubLinks = [
    { name: "Staff Login", path: "/staff-login" },
    { name: "Training Academy", path: "/dashboard/academy" },
    { name: "All Portals Directory", path: "/portals" },
    { name: "Caregiver Login", path: "/login/caregiver" },
    { name: "RN Supervisor Login", path: "/login/rn-supervisor" },
    { name: "Coordinator Portal", path: "/login/coordinator" },
    { name: "Super Admin Login", path: "/login/superadmin" },
  ];

  return (
    <div className="min-h-screen bg-[#F7F8FA] text-[#263044] font-sans selection:bg-[#EEF6F6] selection:text-[#212E61] flex flex-col">
      {/* Unified Sticky Global Header */}
      <header
        ref={headerRef}
        className="fixed top-0 left-0 right-0 z-[100] bg-white/95 backdrop-blur-md border-b border-[#E6EAF0] shadow-xs"
      >
        {/* Slim Navy Utility Strip (Desktop 1024px+) */}
        <div className="hidden lg:block bg-[#212E61] text-white border-b border-white/10">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-9 flex items-center justify-between text-xs font-medium">
            <div className="flex items-center gap-4">
              <a
                href={`tel:${cleanContact.phone.replace(/[^+\d]/g, "")}`}
                className="inline-flex items-center gap-1.5 text-white/90 hover:text-[#CEA663] transition-colors duration-150 tabular-nums"
              >
                <Phone size={12} className="text-[#CEA663]" />
                <span>{cleanContact.phone}</span>
              </a>
              <span className="text-white/25" aria-hidden="true">|</span>
              <Link
                to="/contact"
                className="text-white/90 hover:text-[#CEA663] transition-colors duration-150"
              >
                {cleanContact.address}
              </Link>
            </div>
            <p className="text-[#E6EAF0]/90 tracking-wide">
              Compassion &middot; Dignity &middot; Independence
            </p>
          </div>
        </div>

        {/* Primary White Nav Bar */}
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 sm:h-20 flex items-center justify-between gap-4">
          {/* Brand Logo */}
          <Link
            to="/"
            aria-label="Visiting Angels Caregivers Solutions Home"
            className="flex items-center shrink-0 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#212E61]"
          >
            <Logo
              size="sm"
              showWordmark
              subtitle="Caregivers Solutions"
              customUrl={cleanBranding.logoUrl}
            />
          </Link>

          {/* Desktop Navigation (1024px+) */}
          <nav
            aria-label="Main navigation"
            className="hidden lg:flex items-center gap-2.5 xl:gap-5 text-[13px] xl:text-sm font-semibold text-[#263044]"
          >
            <Link
              to="/"
              className={`whitespace-nowrap shrink-0 py-1.5 border-b-2 transition-colors ${
                isRouteActive("/")
                  ? "text-[#212E61] border-[#CEA663]"
                  : "text-[#667085] border-transparent hover:text-[#212E61]"
              }`}
            >
              Home
            </Link>

            <Link
              to="/about"
              className={`whitespace-nowrap shrink-0 py-1.5 border-b-2 transition-colors ${
                isRouteActive("/about")
                  ? "text-[#212E61] border-[#CEA663]"
                  : "text-[#667085] border-transparent hover:text-[#212E61]"
              }`}
            >
              About
            </Link>

            <Link
              to="/services"
              className={`whitespace-nowrap shrink-0 py-1.5 border-b-2 transition-colors ${
                isRouteActive("/services")
                  ? "text-[#212E61] border-[#CEA663]"
                  : "text-[#667085] border-transparent hover:text-[#212E61]"
              }`}
            >
              Services
            </Link>

            <Link
              to="/verify-certificate"
              className={`whitespace-nowrap shrink-0 py-1.5 border-b-2 transition-colors ${
                isRouteActive("/verify-certificate")
                  ? "text-[#212E61] border-[#CEA663]"
                  : "text-[#667085] border-transparent hover:text-[#212E61]"
              }`}
            >
              Verify Certificate
            </Link>

            {/* Care Plans Dropdown */}
            <div
              className="relative"
              onMouseEnter={() => setOpenDesktopDropdown("plans")}
              onMouseLeave={() => setOpenDesktopDropdown(null)}
            >
              <button
                type="button"
                aria-expanded={openDesktopDropdown === "plans"}
                aria-haspopup="true"
                onClick={() =>
                  setOpenDesktopDropdown((prev) => (prev === "plans" ? null : "plans"))
                }
                className={`inline-flex items-center gap-1 whitespace-nowrap shrink-0 py-1.5 border-b-2 transition-colors cursor-pointer ${
                  isRouteActive("/plans") || isRouteActive("/plan") || isRouteActive("/enroll")
                    ? "text-[#212E61] border-[#CEA663]"
                    : "text-[#667085] border-transparent hover:text-[#212E61]"
                }`}
              >
                <span>Care Plans</span>
                <ChevronDown
                  size={15}
                  className={`transition-transform duration-150 ${
                    openDesktopDropdown === "plans" ? "rotate-180" : ""
                  }`}
                />
              </button>

              {openDesktopDropdown === "plans" && (
                <div
                  role="menu"
                  className="absolute left-0 top-full pt-2 w-56 z-50"
                >
                  <div className="bg-white rounded-xl border border-[#E6EAF0] shadow-lg py-1.5">
                    {carePlanSubLinks.map((sub) => (
                      <Link
                        key={sub.path}
                        to={sub.path}
                        role="menuitem"
                        onClick={() => setOpenDesktopDropdown(null)}
                        className={`block px-4 py-2.5 text-sm font-medium transition-colors ${
                          location.pathname === sub.path
                            ? "bg-[#F7F0E4] text-[#212E61] font-semibold"
                            : "text-[#263044] hover:bg-[#EEF6F6] hover:text-[#212E61]"
                        }`}
                      >
                        {sub.name}
                      </Link>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <Link
              to="/dashboard/academy"
              className={`whitespace-nowrap shrink-0 py-1.5 border-b-2 transition-colors ${
                isRouteActive("/dashboard/academy") || isRouteActive("/academy-login")
                  ? "text-[#212E61] border-[#CEA663]"
                  : "text-[#667085] border-transparent hover:text-[#212E61]"
              }`}
            >
              Academy
            </Link>

            <Link
              to="/careers"
              className={`whitespace-nowrap shrink-0 py-1.5 border-b-2 transition-colors ${
                isRouteActive("/careers")
                  ? "text-[#212E61] border-[#CEA663]"
                  : "text-[#667085] border-transparent hover:text-[#212E61]"
              }`}
            >
              Careers
            </Link>

            <Link
              to="/contact"
              className={`whitespace-nowrap shrink-0 py-1.5 border-b-2 transition-colors ${
                isRouteActive("/contact")
                  ? "text-[#212E61] border-[#CEA663]"
                  : "text-[#667085] border-transparent hover:text-[#212E61]"
              }`}
            >
              Contact
            </Link>

            {/* Portals Dropdown */}
            <div
              className="relative"
              onMouseEnter={() => setOpenDesktopDropdown("portals")}
              onMouseLeave={() => setOpenDesktopDropdown(null)}
            >
              <button
                type="button"
                aria-expanded={openDesktopDropdown === "portals"}
                aria-haspopup="true"
                onClick={() =>
                  setOpenDesktopDropdown((prev) => (prev === "portals" ? null : "portals"))
                }
                className={`inline-flex items-center gap-1 whitespace-nowrap shrink-0 py-1.5 border-b-2 transition-colors cursor-pointer ${
                  isRouteActive("/staff-login") || isRouteActive("/portals") || isRouteActive("/login")
                    ? "text-[#212E61] border-[#CEA663]"
                    : "text-[#667085] border-transparent hover:text-[#212E61]"
                }`}
              >
                <span>Portals</span>
                <ChevronDown
                  size={15}
                  className={`transition-transform duration-150 ${
                    openDesktopDropdown === "portals" ? "rotate-180" : ""
                  }`}
                />
              </button>

              {openDesktopDropdown === "portals" && (
                <div
                  role="menu"
                  className="absolute right-0 top-full pt-2 w-60 z-50"
                >
                  <div className="bg-white rounded-xl border border-[#E6EAF0] shadow-lg py-1.5">
                    {portalSubLinks.map((sub, idx) => (
                      <Link
                        key={sub.path}
                        to={sub.path}
                        role="menuitem"
                        onClick={() => setOpenDesktopDropdown(null)}
                        className={`block px-4 py-2.5 text-sm transition-colors ${
                          location.pathname === sub.path
                            ? "bg-[#F7F0E4] text-[#212E61] font-semibold"
                            : idx === 0
                            ? "font-bold text-[#212E61] bg-[#EEF6F6]/70 hover:bg-[#EEF6F6] border-b border-[#E6EAF0]"
                            : "font-medium text-[#263044] hover:bg-[#EEF6F6] hover:text-[#212E61]"
                        }`}
                      >
                        {sub.name}
                      </Link>
                    ))}
                    {isSuperUser && (
                      <Link
                        to="/admin/superadmin"
                        role="menuitem"
                        onClick={() => setOpenDesktopDropdown(null)}
                        className="block px-4 py-2.5 text-sm font-semibold text-[#86602B] bg-[#F7F0E4]/60 hover:bg-[#F7F0E4] border-t border-[#E6EAF0]"
                      >
                        My Super Admin Dashboard
                      </Link>
                    )}
                  </div>
                </div>
              )}
            </div>
          </nav>

          {/* Desktop Action Button */}
          <div className="hidden lg:flex items-center gap-2.5 shrink-0">
            <Link to="/client-login">
              <Button variant="gold" size="sm" className="h-10 px-5 gap-2 rounded-xl">
                <User size={15} />
                <span>Client Login</span>
              </Button>
            </Link>
          </div>

          {/* Mobile & Tablet Controls (< 1024px) */}
          <div className="flex lg:hidden items-center shrink-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-expanded={mobileMenuOpen}
              aria-controls="mobile-nav-drawer"
              aria-label={mobileMenuOpen ? "Close navigation menu" : "Open navigation menu"}
              className="inline-flex items-center justify-center min-h-[44px] min-w-[44px] rounded-xl text-[#212E61] hover:bg-[#F7F8FA] cursor-pointer"
            >
              {mobileMenuOpen ? <X size={24} /> : <Menu size={24} />}
            </button>
          </div>
        </div>
      </header>

      {/* Mobile & Tablet Navigation Drawer (Matches Mobile Brand Reference) */}
      <AnimatePresence>
        {mobileMenuOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.15 }}
              onClick={() => setMobileMenuOpen(false)}
              className="lg:hidden fixed inset-0 bg-[#212E61]/55 backdrop-blur-xs z-[110]"
              aria-hidden="true"
            />
            <motion.aside
              id="mobile-nav-drawer"
              aria-label="Mobile navigation"
              initial={{ x: "100%" }}
              animate={{ x: 0 }}
              exit={{ x: "100%" }}
              transition={{ type: "tween", duration: 0.2 }}
              className="lg:hidden fixed inset-y-0 right-0 w-full max-w-sm bg-[#212E61] text-white z-[120] flex flex-col shadow-2xl"
            >
              {/* Crisp White Top Header Row */}
              <div className="h-16 sm:h-20 px-4 bg-white border-b border-[#E6EAF0] flex items-center justify-between gap-3 shrink-0">
                <Link
                  to="/"
                  onClick={() => setMobileMenuOpen(false)}
                  className="flex items-center"
                >
                  <Logo
                    size="sm"
                    showWordmark
                    subtitle="Caregivers Solutions"
                    customUrl={cleanBranding.logoUrl}
                  />
                </Link>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  aria-label="Close navigation menu"
                  className="inline-flex items-center justify-center min-h-[44px] min-w-[44px] rounded-xl text-[#212E61] hover:bg-[#F7F8FA] cursor-pointer"
                >
                  <X size={24} />
                </button>
              </div>

              {/* Navy Menu Body + Bottom Preview Card */}
              <div className="flex-1 overflow-y-auto px-4 py-4 flex flex-col justify-between gap-5">
                <nav className="space-y-1">
                  {[
                    { name: "Home", path: "/", Icon: Home },
                    { name: "About", path: "/about", Icon: UserCheck },
                    { name: "Services", path: "/services", Icon: Building2 },
                    { name: "Verify Certificate", path: "/verify-certificate", Icon: ShieldCheck },
                  ].map(({ name, path, Icon }) => {
                    const active = isRouteActive(path);
                    return (
                      <Link
                        key={path}
                        to={path}
                        onClick={() => setMobileMenuOpen(false)}
                        className={`flex items-center justify-between min-h-[46px] px-4 rounded-xl text-sm transition-colors ${
                          active
                            ? "bg-gradient-to-r from-[#C89B52] via-[#D8B272] to-[#E5C58A] text-[#212E61] font-bold shadow-sm"
                            : "text-white font-medium hover:bg-white/10 border-b border-white/10 rounded-none first:rounded-t-xl"
                        }`}
                      >
                        <span className="flex items-center gap-3.5">
                          <Icon size={18} className={active ? "text-[#212E61]" : "text-white"} />
                          <span>{name}</span>
                        </span>
                        <ChevronRight size={16} className={active ? "text-[#212E61]" : "text-white/55"} />
                      </Link>
                    );
                  })}

                  {/* Care Plans Touch Accordion */}
                  <div className="border-b border-white/10">
                    <button
                      type="button"
                      aria-expanded={openMobileSub === "plans"}
                      onClick={() =>
                        setOpenMobileSub((prev) => (prev === "plans" ? null : "plans"))
                      }
                      className={`w-full flex items-center justify-between min-h-[46px] px-4 text-sm transition-colors cursor-pointer ${
                        isRouteActive("/plans") || isRouteActive("/plan") || isRouteActive("/enroll")
                          ? "bg-gradient-to-r from-[#C89B52] via-[#D8B272] to-[#E5C58A] text-[#212E61] font-bold rounded-xl"
                          : "text-white font-medium hover:bg-white/10"
                      }`}
                    >
                      <span className="flex items-center gap-3.5">
                        <ClipboardList size={18} />
                        <span>Care Plans</span>
                      </span>
                      <ChevronDown
                        size={17}
                        className={`transition-transform duration-150 ${
                          openMobileSub === "plans" ? "rotate-180" : ""
                        }`}
                      />
                    </button>
                    {openMobileSub === "plans" && (
                      <div className="ml-6 pl-3 border-l border-white/20 space-y-1 py-1.5">
                        {carePlanSubLinks.map((sub) => (
                          <Link
                            key={sub.path}
                            to={sub.path}
                            onClick={() => setMobileMenuOpen(false)}
                            className="flex items-center min-h-[44px] px-3 rounded-lg text-sm text-[#E6EAF0] hover:bg-white/10 hover:text-white"
                          >
                            {sub.name}
                          </Link>
                        ))}
                      </div>
                    )}
                  </div>

                  {[
                    { name: "Training Academy", path: "/dashboard/academy", Icon: GraduationCap },
                    { name: "Careers", path: "/careers", Icon: Users },
                    { name: "Contact", path: "/contact", Icon: PhoneCall },
                  ].map(({ name, path, Icon }) => {
                    const active =
                      path === "/dashboard/academy"
                        ? isRouteActive("/dashboard/academy") || isRouteActive("/academy-login")
                        : isRouteActive(path);
                    return (
                      <Link
                        key={path}
                        to={path}
                        onClick={() => setMobileMenuOpen(false)}
                        className={`flex items-center justify-between min-h-[46px] px-4 transition-colors ${
                          active
                            ? "bg-gradient-to-r from-[#C89B52] via-[#D8B272] to-[#E5C58A] text-[#212E61] font-bold rounded-xl shadow-sm"
                            : "text-white text-sm font-medium hover:bg-white/10 border-b border-white/10"
                        }`}
                      >
                        <span className="flex items-center gap-3.5">
                          <Icon size={18} className={active ? "text-[#212E61]" : "text-white"} />
                          <span>{name}</span>
                        </span>
                        <ChevronRight size={16} className={active ? "text-[#212E61]" : "text-white/55"} />
                      </Link>
                    );
                  })}

                  {/* Portals Touch Accordion */}
                  <div className="border-b border-white/10">
                    <button
                      type="button"
                      aria-expanded={openMobileSub === "portals"}
                      onClick={() =>
                        setOpenMobileSub((prev) => (prev === "portals" ? null : "portals"))
                      }
                      className={`w-full flex items-center justify-between min-h-[46px] px-4 text-sm transition-colors cursor-pointer ${
                        isRouteActive("/staff-login") || isRouteActive("/portals") || isRouteActive("/login")
                          ? "bg-gradient-to-r from-[#C89B52] via-[#D8B272] to-[#E5C58A] text-[#212E61] font-bold rounded-xl"
                          : "text-white font-medium hover:bg-white/10"
                      }`}
                    >
                      <span className="flex items-center gap-3.5">
                        <ShieldCheck size={18} />
                        <span>Portals</span>
                      </span>
                      <ChevronDown
                        size={17}
                        className={`transition-transform duration-150 ${
                          openMobileSub === "portals" ? "rotate-180" : ""
                        }`}
                      />
                    </button>
                    {openMobileSub === "portals" && (
                      <div className="ml-6 pl-3 border-l border-white/20 space-y-1 py-1.5">
                        {portalSubLinks.map((sub) => (
                          <Link
                            key={sub.path}
                            to={sub.path}
                            onClick={() => setMobileMenuOpen(false)}
                            className="flex items-center min-h-[44px] px-3 rounded-lg text-sm text-[#E6EAF0] hover:bg-white/10 hover:text-white"
                          >
                            {sub.name}
                          </Link>
                        ))}
                        {isSuperUser && (
                          <Link
                            to="/admin/superadmin"
                            onClick={() => setMobileMenuOpen(false)}
                            className="flex items-center min-h-[44px] px-3 rounded-lg text-sm font-semibold text-[#CEA663] hover:bg-white/10"
                          >
                            My Super Admin Dashboard
                          </Link>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Client Login Link */}
                  <Link
                    to="/client-login"
                    onClick={() => setMobileMenuOpen(false)}
                    className={`flex items-center justify-between min-h-[46px] px-4 text-sm transition-colors ${
                      isRouteActive("/client-login")
                        ? "bg-gradient-to-r from-[#C89B52] via-[#D8B272] to-[#E5C58A] text-[#212E61] font-bold rounded-xl"
                        : "text-white font-medium hover:bg-white/10 border-b border-white/10"
                    }`}
                  >
                    <span className="flex items-center gap-3.5">
                      <User size={18} />
                      <span>Client Login</span>
                    </span>
                    <ChevronRight
                      size={16}
                      className={isRouteActive("/client-login") ? "text-[#212E61]" : "text-white/55"}
                    />
                  </Link>
                </nav>

                {/* Bottom Visual Feature Card (Matches Mobile Reference Mockup) */}
                <div className="rounded-2xl overflow-hidden bg-[#F5F7FA] relative border border-white/15 shadow-lg shrink-0">
                  <div className="relative h-52 w-full">
                    <img
                      src={vacsNurseHeroImg}
                      alt="Visiting Angels nurse caring for an older adult"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover object-[72%_20%]"
                    />
                    <div
                      className="absolute inset-0 bg-gradient-to-b from-[#F5F7FA] via-[#F5F7FA]/80 to-transparent"
                      aria-hidden="true"
                    />
                    <div
                      className="absolute inset-0 bg-gradient-to-r from-[#F5F7FA]/90 via-[#F5F7FA]/45 to-transparent"
                      aria-hidden="true"
                    />
                    <div className="relative z-10 h-full p-4 flex flex-col justify-between">
                      <div>
                        <p className="text-lg font-extrabold text-[#212E61] leading-tight">
                          Compassionate Care.
                        </p>
                        <p className="text-lg font-extrabold text-[#86602B] leading-tight">
                          A Better Tomorrow.
                        </p>
                      </div>
                      <Link
                        to="/services"
                        onClick={() => setMobileMenuOpen(false)}
                        className="w-full min-h-[44px] rounded-xl bg-gradient-to-r from-[#C89B52] via-[#D8B272] to-[#E5C58A] text-[#212E61] font-bold text-sm shadow-md flex items-center justify-center gap-2 hover:brightness-95 transition-colors duration-150"
                      >
                        <span>Explore Our Services</span>
                        <ArrowRight size={16} />
                      </Link>
                    </div>
                  </div>
                </div>
              </div>
            </motion.aside>
          </>
        )}
      </AnimatePresence>

      <main className="flex-grow">{children}</main>

      <SiteFooter cmsBranding={cleanBranding} cmsContact={cleanContact} />
    </div>
  );
}
