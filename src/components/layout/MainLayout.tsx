import React, { useState, useEffect, useRef } from "react";
import { Link, useLocation } from "react-router-dom";
import { AnimatePresence, motion } from "motion/react";
import {
  Menu,
  X,
  ChevronDown,
  ChevronRight,
  User,
  UserPlus,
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
  Globe,
  Languages,
  HelpCircle,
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
  const [diasporaModalOpen, setDiasporaModalOpen] = useState(false);
  const [cmsBranding, setCmsBranding] = useState<any>(null);
  const [cmsContact, setCmsContact] = useState<any>(null);
  const [user, setUser] = useState<any>(null);

  const location = useLocation();
  const headerRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const unsub = auth.onAuthStateChanged((u) => setUser(u));
    return unsub;
  }, []);

  const [selectedLang, setSelectedLang] = useState<string>(() => {
    if (typeof document !== "undefined") {
      const m = document.cookie.match(/(?:^|;\s*)googtrans=\/en\/([^;]+)/);
      if (m?.[1]) return m[1];
    }
    return "en";
  });

  useEffect(() => {
    if (typeof window !== "undefined" && !(window as any).googleTranslateLoaded) {
      (window as any).googleTranslateLoaded = true;
      (window as any).googleTranslateElementInit = () => {
        if ((window as any).google && (window as any).google.translate) {
          new (window as any).google.translate.TranslateElement(
            {
              pageLanguage: "en",
              includedLanguages: "en,fr,es,de,ar,ig,yo,ha,pt,zh-CN",
              autoDisplay: false,
            },
            "google_translate_element"
          );
        }
      };
      const script = document.createElement("script");
      script.src =
        "https://translate.google.com/translate_a/element.js?cb=googleTranslateElementInit";
      script.async = true;
      document.body.appendChild(script);
    }
  }, []);

  const handleLanguageChange = (langCode: string) => {
    setSelectedLang(langCode);
    if (typeof document !== "undefined") {
      if (langCode === "en") {
        document.cookie = "googtrans=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/;";
      } else {
        document.cookie = `googtrans=/en/${langCode}; path=/;`;
      }
      const triggerSelect = () => {
        const combo = document.querySelector<HTMLSelectElement>(".goog-te-combo");
        if (!combo) return false;
        combo.value = langCode;
        combo.dispatchEvent(new Event("change", { bubbles: true }));
        return true;
      };
      if (!triggerSelect()) {
        let attempts = 0;
        const timer = window.setInterval(() => {
          attempts += 1;
          if (triggerSelect() || attempts >= 12) {
            window.clearInterval(timer);
          }
        }, 250);
      }
    }
  };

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
    { name: "Home Care Services", path: "/services" },
  ];

  const academySubLinks = [
    { name: "Academy Home & Fees", path: "/dashboard/academy" },
    { name: "Level 1: Personal Care (PCA)", path: "/portal/student/classroom?tier=TIER_1" },
    { name: "Level 2: Home Care (HCA)", path: "/portal/student/classroom?tier=TIER_2" },
    { name: "Level 3: Senior Care I (SCA I)", path: "/portal/student/classroom?tier=TIER_3" },
    { name: "Level 4: Senior Care II (SCA II)", path: "/portal/student/classroom?tier=TIER_4" },
    { name: "Hands-On Skills Lab", path: "/portal/student/skills-lab" },
    { name: "Nurse Calls & Practice Exams", path: "/portal/student/simulations" },
    { name: "Verify a Certificate", path: "/verify-certificate" },
  ];

  const portalSubLinks = [
    { name: "Staff Login", path: "/staff-login" },
    { name: "Training Academy", path: "/dashboard/academy" },
    { name: "Download App & WhatsApp", path: "/download" },
    { name: "All Portals Directory", path: "/portals" },
    { name: "Caregiver Login", path: "/login/caregiver" },
    { name: "RN Supervisor Login", path: "/login/rn-supervisor" },
    { name: "HR Manager Login", path: "/login/hr" },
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
              <button
                type="button"
                onClick={() => setDiasporaModalOpen(true)}
                className="inline-flex items-center gap-1.5 text-[#CEA663] hover:text-white font-bold transition-colors cursor-pointer"
              >
                <Globe size={13} />
                <span>🌍 Diaspora &amp; Global Access</span>
              </button>
            </div>
            <div className="flex items-center gap-3">
              <div id="google_translate_element" className="hidden" aria-hidden="true" />
              <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-white/95">
                <Languages size={14} className="text-[#CEA663] shrink-0" aria-hidden="true" />
                <span className="sr-only">Translate page language</span>
                <select
                  aria-label="Language"
                  value={selectedLang}
                  onChange={(e) => handleLanguageChange(e.target.value)}
                  className="h-7 px-2 rounded-lg bg-white/10 hover:bg-white/15 border border-[#CEA663]/45 text-white text-xs font-semibold focus:outline-none focus:border-[#CEA663] cursor-pointer"
                >
                  <option value="en" className="text-[#212E61] bg-white">English (EN)</option>
                  <option value="ig" className="text-[#212E61] bg-white">Igbo</option>
                  <option value="yo" className="text-[#212E61] bg-white">Yoruba</option>
                  <option value="ha" className="text-[#212E61] bg-white">Hausa</option>
                  <option value="fr" className="text-[#212E61] bg-white">French</option>
                  <option value="es" className="text-[#212E61] bg-white">Spanish</option>
                  <option value="pt" className="text-[#212E61] bg-white">Portuguese</option>
                  <option value="de" className="text-[#212E61] bg-white">German</option>
                  <option value="ar" className="text-[#212E61] bg-white">Arabic</option>
                  <option value="zh-CN" className="text-[#212E61] bg-white">Chinese</option>
                </select>
              </label>
              <span className="text-white/25" aria-hidden="true">|</span>
              <p className="text-[#E6EAF0]/90 tracking-wide">
                Compassion &middot; Dignity &middot; Independence
              </p>
            </div>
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
                  isRouteActive("/plans") || isRouteActive("/services")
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

            {/* Academy Dropdown */}
            <div
              className="relative"
              onMouseEnter={() => setOpenDesktopDropdown("academy")}
              onMouseLeave={() => setOpenDesktopDropdown(null)}
            >
              <button
                type="button"
                aria-expanded={openDesktopDropdown === "academy"}
                aria-haspopup="true"
                onClick={() =>
                  setOpenDesktopDropdown((prev) => (prev === "academy" ? null : "academy"))
                }
                className={`inline-flex items-center gap-1 whitespace-nowrap shrink-0 py-1.5 border-b-2 transition-colors cursor-pointer ${
                  isRouteActive("/dashboard/academy") ||
                  isRouteActive("/academy-login") ||
                  isRouteActive("/portal/student")
                    ? "text-[#212E61] border-[#CEA663]"
                    : "text-[#667085] border-transparent hover:text-[#212E61]"
                }`}
              >
                <span>Academy</span>
                <ChevronDown
                  size={15}
                  className={`transition-transform duration-150 ${
                    openDesktopDropdown === "academy" ? "rotate-180" : ""
                  }`}
                />
              </button>

              {openDesktopDropdown === "academy" && (
                <div
                  role="menu"
                  className="absolute left-0 top-full pt-2 w-64 z-50"
                >
                  <div className="bg-white rounded-xl border border-[#E6EAF0] shadow-lg py-1.5">
                    {academySubLinks.map((sub, idx) => (
                      <Link
                        key={sub.path}
                        to={sub.path}
                        role="menuitem"
                        onClick={() => setOpenDesktopDropdown(null)}
                        className={`block px-4 py-2.5 text-sm transition-colors ${
                          location.pathname + location.search === sub.path
                            ? "bg-[#F7F0E4] text-[#212E61] font-semibold"
                            : idx === 0
                            ? "font-bold text-[#212E61] bg-[#EEF6F6]/70 hover:bg-[#EEF6F6] border-b border-[#E6EAF0]"
                            : "font-medium text-[#263044] hover:bg-[#EEF6F6] hover:text-[#212E61]"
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

          {/* Desktop Action Buttons */}
          <div className="hidden lg:flex items-center gap-2 shrink-0">
            <Link to="/enroll">
              <Button variant="outline" size="sm" className="h-10 px-4 gap-1.5 rounded-xl whitespace-nowrap">
                <UserPlus size={15} />
                <span>Client Signup</span>
              </Button>
            </Link>
            <Link to="/client-login">
              <Button variant="gold" size="sm" className="h-10 px-4 gap-1.5 rounded-xl whitespace-nowrap">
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
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      setDiasporaModalOpen(true);
                    }}
                    title="Diaspora & Global Access"
                    className="inline-flex items-center justify-center min-h-[40px] px-3 rounded-xl bg-[#F7F0E4] text-[#86602B] text-xs font-bold gap-1 cursor-pointer"
                  >
                    <Globe size={14} />
                    <span>Global</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setMobileMenuOpen(false)}
                    aria-label="Close navigation menu"
                    className="inline-flex items-center justify-center min-h-[44px] min-w-[44px] rounded-xl text-[#212E61] hover:bg-[#F7F8FA] cursor-pointer"
                  >
                    <X size={24} />
                  </button>
                </div>
              </div>

              {/* Navy Menu Body + Bottom Preview Card */}
              <div className="flex-1 overflow-y-auto px-4 py-4 flex flex-col justify-between gap-5">
                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-white/10 border border-[#CEA663]/40">
                    <span className="inline-flex items-center gap-2 text-xs font-semibold text-[#CEA663]">
                      <Languages size={15} />
                      <span>Language</span>
                    </span>
                    <select
                      aria-label="Mobile Language Selector"
                      value={selectedLang}
                      onChange={(e) => handleLanguageChange(e.target.value)}
                      className="h-8 px-2.5 rounded-lg bg-[#212E61] border border-white/25 text-white text-xs font-semibold cursor-pointer"
                    >
                      <option value="en">English (EN)</option>
                      <option value="ig">Igbo</option>
                      <option value="yo">Yoruba</option>
                      <option value="ha">Hausa</option>
                      <option value="fr">French</option>
                      <option value="es">Spanish</option>
                      <option value="pt">Portuguese</option>
                      <option value="de">German</option>
                      <option value="ar">Arabic</option>
                      <option value="zh-CN">Chinese</option>
                    </select>
                  </div>
                  <nav className="space-y-1">
                  {[
                    { name: "Home", path: "/", Icon: Home },
                    { name: "About", path: "/about", Icon: UserCheck },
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
                        isRouteActive("/plans") || isRouteActive("/services")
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

                  {/* Academy Touch Accordion */}
                  <div className="border-b border-white/10">
                    <button
                      type="button"
                      aria-expanded={openMobileSub === "academy"}
                      onClick={() =>
                        setOpenMobileSub((prev) => (prev === "academy" ? null : "academy"))
                      }
                      className={`w-full flex items-center justify-between min-h-[46px] px-4 text-sm transition-colors cursor-pointer ${
                        isRouteActive("/dashboard/academy") ||
                        isRouteActive("/academy-login") ||
                        isRouteActive("/portal/student")
                          ? "bg-gradient-to-r from-[#C89B52] via-[#D8B272] to-[#E5C58A] text-[#212E61] font-bold rounded-xl"
                          : "text-white font-medium hover:bg-white/10"
                      }`}
                    >
                      <span className="flex items-center gap-3.5">
                        <GraduationCap size={18} />
                        <span>Training Academy</span>
                      </span>
                      <ChevronDown
                        size={17}
                        className={`transition-transform duration-150 ${
                          openMobileSub === "academy" ? "rotate-180" : ""
                        }`}
                      />
                    </button>
                    {openMobileSub === "academy" && (
                      <div className="ml-6 pl-3 border-l border-white/20 space-y-1 py-1.5">
                        {academySubLinks.map((sub) => (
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
                    { name: "Careers", path: "/careers", Icon: Users },
                    { name: "Contact", path: "/contact", Icon: PhoneCall },
                  ].map(({ name, path, Icon }) => {
                    const active = isRouteActive(path);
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

                  {/* Client Login & Client Signup Links */}
                  <div className="grid grid-cols-2 gap-2 pt-2">
                    <Link
                      to="/enroll"
                      onClick={() => setMobileMenuOpen(false)}
                      className={`flex items-center justify-center gap-2 min-h-[46px] px-3 rounded-xl text-sm font-semibold transition-colors ${
                        isRouteActive("/enroll")
                          ? "bg-gradient-to-r from-[#C89B52] via-[#D8B272] to-[#E5C58A] text-[#212E61] font-bold"
                          : "bg-white/10 text-white border border-white/20 hover:bg-white/20"
                      }`}
                    >
                      <UserPlus size={16} />
                      <span>Client Signup</span>
                    </Link>
                    <Link
                      to="/client-login"
                      onClick={() => setMobileMenuOpen(false)}
                      className={`flex items-center justify-center gap-2 min-h-[46px] px-3 rounded-xl text-sm font-semibold transition-colors ${
                        isRouteActive("/client-login")
                          ? "bg-gradient-to-r from-[#C89B52] via-[#D8B272] to-[#E5C58A] text-[#212E61] font-bold"
                          : "bg-[#CEA663] text-[#212E61] font-bold hover:brightness-95"
                      }`}
                    >
                      <User size={16} />
                      <span>Client Login</span>
                    </Link>
                  </div>
                </nav>
                </div>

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
                          Dependable Home Care.
                        </p>
                        <p className="text-sm font-bold text-[#86602B] leading-tight mt-0.5">
                          Across Nigeria
                        </p>
                      </div>
                      <Link
                        to="/enroll"
                        onClick={() => setMobileMenuOpen(false)}
                        className="w-full min-h-[44px] rounded-xl bg-gradient-to-r from-[#C89B52] via-[#D8B272] to-[#E5C58A] text-[#212E61] font-bold text-sm shadow-md flex items-center justify-center gap-2 hover:brightness-95 transition-colors duration-150"
                      >
                        <span>Client Signup</span>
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

      {/* Diaspora & Global Access Help Modal */}
      {diasporaModalOpen && (
        <div className="fixed inset-0 z-[150] flex items-center justify-center p-4 bg-[#263044]/70 backdrop-blur-sm overflow-y-auto">
          <div className="bg-white w-full max-w-lg rounded-2xl shadow-2xl border border-[#E6EAF0] overflow-hidden my-6">
            <div className="bg-[#212E61] text-white p-5 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-white/15 flex items-center justify-center text-[#CEA663]">
                  <Globe size={22} />
                </div>
                <div>
                  <h3 className="text-lg font-bold">Global &amp; Diaspora Access Hub</h3>
                  <p className="text-xs text-[#A3C7CF]">Visiting Angels Caregivers Solutions Worldwide</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDiasporaModalOpen(false)}
                className="w-9 h-9 rounded-xl hover:bg-white/10 text-white flex items-center justify-center cursor-pointer"
              >
                <X size={20} />
              </button>
            </div>
            <div className="p-6 space-y-4 text-sm text-[#263044]">
              <div className="p-4 rounded-xl bg-[#EEF6F6] border border-[#A3C7CF] text-[#212E61] space-y-2">
                <p className="font-bold flex items-center gap-2">
                  <HelpCircle size={18} className="shrink-0 text-[#86602B]" />
                  <span>Accessing VACS from outside Nigeria</span>
                </p>
                <p className="text-xs leading-relaxed">
                  If you are in the UK, USA, Canada, Europe, or Diaspora and experiencing connection issues with <strong>visitingangels.com.ng</strong> due to regional DNS lookup or international ISP propagation:
                </p>
                <ul className="text-xs list-disc pl-4 space-y-1">
                  <li>Use Cloudflare Public DNS (<code className="bg-white px-1 rounded font-bold">1.1.1.1</code>) or Google DNS (<code className="bg-white px-1 rounded font-bold">8.8.8.8</code>) on your device or Wi-Fi router.</li>
                  <li>Use our secure cloud gateway URL: <a href="https://visitingangels.com.ng" className="underline font-bold text-[#212E61]">visitingangels.com.ng</a> or bookmark our app web domain.</li>
                  <li>Use the Google Translate widget at the top right to instantly view the website in French, Spanish, German, Arabic, or any local language.</li>
                </ul>
              </div>

              <div className="space-y-2">
                <p className="font-bold text-xs uppercase tracking-wider text-[#667085]">International Family Support &amp; Sponsorship</p>
                <p className="text-xs text-[#667085] leading-relaxed">
                  We assist diaspora families in coordinating, sponsoring, and paying for professional home care, live-in elderly care, and RN supervision for parents back home in Owerri and across Nigeria.
                </p>
              </div>

              <div className="flex flex-col sm:flex-row gap-3 pt-2">
                <a
                  href="https://wa.me/2348062146613?text=Hello%20VACS%20Diaspora%20Support%2C%20I%20am%20calling%20from%20abroad%20to%20arrange%20care."
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex-1 h-11 px-4 rounded-xl bg-[#25D366] text-white font-bold text-xs flex items-center justify-center gap-2 shadow-sm hover:brightness-95 transition-all"
                >
                  <span>Chat on WhatsApp (+234 806 214 6613)</span>
                </a>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setDiasporaModalOpen(false)}
                  className="h-11 px-5 rounded-xl text-xs font-semibold"
                >
                  Close
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
