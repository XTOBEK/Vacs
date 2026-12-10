import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Mail, MapPin, Phone, Instagram, Linkedin, Twitter, CheckCircle2 } from "lucide-react";
import { doc, onSnapshot } from "firebase/firestore";
import { db, handleFirestoreError, OperationType } from "../../lib/firebase";
import Logo from "../ui/Logo";
import { sanitizeCmsBranding, sanitizeCmsContact } from "../../lib/cmsDefaults";

interface SiteFooterProps {
  cmsBranding?: any;
  cmsContact?: any;
}

export default function SiteFooter({
  cmsBranding: propBranding,
  cmsContact: propContact,
}: SiteFooterProps) {
  const [cmsBranding, setCmsBranding] = useState<any>(propBranding || null);
  const [cmsContact, setCmsContact] = useState<any>(propContact || null);
  const [newsletterEmail, setNewsletterEmail] = useState("");
  const [submittingNews, setSubmittingNews] = useState(false);
  const [newsFeedback, setNewsFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  useEffect(() => {
    if (propBranding) {
      setCmsBranding(propBranding);
      return;
    }
    const unsub = onSnapshot(
      doc(db, "cms", "branding"),
      (snap) => {
        if (snap.exists()) setCmsBranding(snap.data());
      },
      (error) => handleFirestoreError(error, OperationType.GET, "cms/branding")
    );
    return unsub;
  }, [propBranding]);

  useEffect(() => {
    if (propContact) {
      setCmsContact(propContact);
      return;
    }
    const unsub = onSnapshot(
      doc(db, "cms", "contact"),
      (snap) => {
        if (snap.exists()) setCmsContact(snap.data());
      },
      (error) => handleFirestoreError(error, OperationType.GET, "cms/contact")
    );
    return unsub;
  }, [propContact]);

  const handleSubscribe = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = newsletterEmail.trim();
    if (!cleaned || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleaned)) {
      setNewsFeedback({ type: "err", text: "Please enter a valid email address." });
      return;
    }
    setSubmittingNews(true);
    setNewsFeedback(null);
    try {
      const res = await fetch("/api/newsletter", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: cleaned }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not subscribe.");
      setNewsFeedback({ type: "ok", text: "Subscribed. Care tips will arrive in your inbox." });
      setNewsletterEmail("");
    } catch (err: any) {
      setNewsFeedback({ type: "err", text: err.message || "Could not subscribe right now." });
    } finally {
      setSubmittingNews(false);
    }
  };

  const currentYear = Math.max(2026, new Date().getFullYear());
  const cleanBranding = sanitizeCmsBranding(cmsBranding);
  const cleanContact = sanitizeCmsContact(cmsContact);
  const orgName = cleanBranding.name;
  const tagline = cleanBranding.tagline;
  const address = cleanContact.address;
  const rawPhone = cleanContact.phone;
  const telHref = `tel:${rawPhone.replace(/[^+\d]/g, "")}`;
  const email = cleanContact.email;

  const socialLinks = [
    cleanContact.instagramUrl ? { label: "Instagram", href: cleanContact.instagramUrl, Icon: Instagram } : null,
    cleanContact.linkedinUrl ? { label: "LinkedIn", href: cleanContact.linkedinUrl, Icon: Linkedin } : null,
    cleanContact.twitterUrl ? { label: "Twitter", href: cleanContact.twitterUrl, Icon: Twitter } : null,
  ].filter(Boolean) as { label: string; href: string; Icon: React.ComponentType<{ size?: number }> }[];

  return (
    <footer className="bg-[#212E61] text-white border-t border-white/10 relative overflow-hidden">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-14 relative z-10">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-8 lg:gap-7">
          {/* Column 1: VACS Identity */}
          <div className="lg:col-span-3 space-y-4">
            <Link to="/" className="inline-flex items-center">
              <Logo
                size="md"
                inverted
                showWordmark
                subtitle="Caregivers Solutions"
                customUrl={cleanBranding.logoUrl}
              />
            </Link>
            <p className="text-sm text-[#E6EAF0]/90 leading-relaxed max-w-xs">
              {tagline}
            </p>
            {socialLinks.length > 0 && (
              <div className="flex items-center gap-2.5 pt-1">
                {socialLinks.map(({ label, href, Icon }) => (
                  <a
                    key={label}
                    href={href}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={label}
                    className="w-9 h-9 rounded-full bg-white/10 border border-white/15 flex items-center justify-center text-white hover:bg-[#CEA663] hover:text-[#212E61] transition-colors"
                  >
                    <Icon size={16} />
                  </a>
                ))}
              </div>
            )}
          </div>

          {/* Column 2: Quick Links */}
          <div className="lg:col-span-2 space-y-3.5">
            <h3 className="text-xs font-bold uppercase tracking-wider text-white">
              Quick Links
            </h3>
            <ul className="space-y-2 text-sm text-[#E6EAF0]/90">
              <li>
                <Link to="/about" className="hover:text-[#CEA663] transition-colors inline-block py-0.5">
                  About
                </Link>
              </li>
              <li>
                <Link to="/services" className="hover:text-[#CEA663] transition-colors inline-block py-0.5">
                  Services
                </Link>
              </li>
              <li>
                <Link to="/plans" className="hover:text-[#CEA663] transition-colors inline-block py-0.5">
                  Care Plans
                </Link>
              </li>
              <li>
                <Link to="/dashboard/academy" className="hover:text-[#CEA663] transition-colors inline-block py-0.5">
                  Training Academy
                </Link>
              </li>
              <li>
                <Link to="/verify-certificate" className="hover:text-[#CEA663] transition-colors inline-block py-0.5">
                  Verify Certificate
                </Link>
              </li>
              <li>
                <Link to="/careers" className="hover:text-[#CEA663] transition-colors inline-block py-0.5">
                  Careers
                </Link>
              </li>
              <li>
                <Link to="/contact" className="hover:text-[#CEA663] transition-colors inline-block py-0.5">
                  Contact
                </Link>
              </li>
            </ul>
          </div>

          {/* Column 3: Portals */}
          <div className="lg:col-span-2 space-y-3.5">
            <h3 className="text-xs font-bold uppercase tracking-wider text-white">
              Portals
            </h3>
            <ul className="space-y-2 text-sm text-[#E6EAF0]/90">
              <li>
                <Link to="/client-login" className="hover:text-[#CEA663] transition-colors inline-block py-0.5 font-semibold text-white">
                  Client Login
                </Link>
              </li>
              <li>
                <Link to="/staff-login" className="hover:text-[#CEA663] transition-colors inline-block py-0.5 font-semibold text-white">
                  Staff Login
                </Link>
              </li>
              <li>
                <Link to="/login/caregiver" className="hover:text-[#CEA663] transition-colors inline-block py-0.5">
                  Caregiver Portal
                </Link>
              </li>
              <li>
                <Link to="/login/rn-supervisor" className="hover:text-[#CEA663] transition-colors inline-block py-0.5">
                  RN Supervisor Portal
                </Link>
              </li>
              <li>
                <Link to="/login/coordinator" className="hover:text-[#CEA663] transition-colors inline-block py-0.5">
                  Coordinator Portal
                </Link>
              </li>
              <li>
                <Link to="/dashboard/academy" className="hover:text-[#CEA663] transition-colors inline-block py-0.5">
                  Training Academy
                </Link>
              </li>
              <li>
                <Link to="/portals" className="hover:text-[#CEA663] transition-colors inline-block py-0.5">
                  All Portals
                </Link>
              </li>
            </ul>
          </div>

          {/* Column 4: Contact */}
          <div className="lg:col-span-2 space-y-3.5">
            <h3 className="text-xs font-bold uppercase tracking-wider text-white">
              Contact
            </h3>
            <ul className="space-y-2.5 text-sm text-[#E6EAF0]/90">
              <li className="flex items-start gap-2.5">
                <MapPin size={16} className="text-[#CEA663] shrink-0 mt-0.5" />
                <span>{address}</span>
              </li>
              <li>
                <a
                  href={telHref}
                  className="flex items-center gap-2.5 hover:text-[#CEA663] transition-colors"
                >
                  <Phone size={16} className="text-[#CEA663] shrink-0" />
                  <span className="tabular-nums">{rawPhone}</span>
                </a>
              </li>
              <li>
                <a
                  href={`mailto:${email}`}
                  className="flex items-center gap-2.5 hover:text-[#CEA663] transition-colors break-all"
                >
                  <Mail size={16} className="text-[#CEA663] shrink-0" />
                  <span>{email}</span>
                </a>
              </li>
            </ul>
          </div>

          {/* Column 5: Stay Connected Newsletter */}
          <div className="lg:col-span-3 space-y-3.5">
            <h3 className="text-xs font-bold uppercase tracking-wider text-white">
              Stay Connected
            </h3>
            <p className="text-sm text-[#E6EAF0]/90">
              Get helpful care tips and updates.
            </p>
            <form onSubmit={handleSubscribe} className="flex items-stretch rounded-xl overflow-hidden bg-white p-1 shadow-sm">
              <label htmlFor="footer-newsletter-email" className="sr-only">
                Your Email Address
              </label>
              <input
                id="footer-newsletter-email"
                type="email"
                value={newsletterEmail}
                onChange={(e) => setNewsletterEmail(e.target.value)}
                placeholder="Your Email Address"
                className="flex-1 min-w-0 px-3 py-2 text-xs sm:text-sm text-[#263044] placeholder:text-[#667085] bg-transparent outline-none"
              />
              <button
                type="submit"
                disabled={submittingNews}
                className="px-4 py-2 rounded-lg bg-[#CEA663] text-[#212E61] text-xs font-bold hover:bg-[#C1964F] transition-colors cursor-pointer shrink-0 disabled:opacity-60"
              >
                {submittingNews ? "..." : "Subscribe"}
              </button>
            </form>
            {newsFeedback && (
              <p
                className={`text-xs font-semibold flex items-center gap-1.5 ${
                  newsFeedback.type === "ok" ? "text-[#A3C7CF]" : "text-[#FCA5A5]"
                }`}
              >
                {newsFeedback.type === "ok" && <CheckCircle2 size={14} />}
                <span>{newsFeedback.text}</span>
              </p>
            )}
          </div>
        </div>

        {/* Non-Medical Home Care Notice */}
        <div className="mt-10 p-4 rounded-xl bg-white/5 border border-white/15 text-xs text-[#E6EAF0]/90 leading-relaxed text-center max-w-4xl mx-auto">
          <strong className="text-[#CEA663]">Non-Medical Care Notice:</strong>{" "}
          Visiting Angels Caregivers Solutions (VACS) provides non-medical home care, daily living assistance, and care coordination. VACS is not a hospital, clinic, or medical facility and does not provide clinical diagnosis, medical treatment, or emergency clinical services.
        </div>

        {/* Bottom Copyright & Legal Row */}
        <div className="mt-6 pt-6 border-t border-white/15 flex flex-col sm:flex-row items-center justify-center gap-3 sm:gap-5 text-xs text-[#E6EAF0]/80">
          <p className="text-center">
            &copy; {currentYear} {orgName}. All Rights Reserved.
          </p>
          <span className="hidden sm:inline text-white/30" aria-hidden="true">|</span>
          <div className="flex flex-wrap items-center justify-center gap-4">
            <Link to="/faq" className="hover:text-[#CEA663] transition-colors">
              FAQ
            </Link>
            <Link to="/privacy" className="hover:text-[#CEA663] transition-colors">
              Privacy Policy
            </Link>
            <Link to="/terms" className="hover:text-[#CEA663] transition-colors">
              Terms of Service
            </Link>
          </div>
        </div>
      </div>

      {/* Decorative Corner Curve Wave Accent */}
      <svg
        aria-hidden="true"
        viewBox="0 0 360 80"
        className="pointer-events-none select-none absolute bottom-0 right-0 w-72 sm:w-96 h-16 sm:h-20 z-0"
        preserveAspectRatio="none"
      >
        <path
          d="M0,80 C110,70 210,18 360,0 L360,80 Z"
          fill="#CEA663"
          fillOpacity="0.92"
        />
        <path
          d="M40,80 C145,74 240,34 360,22 L360,80 Z"
          fill="#A3C7CF"
          fillOpacity="0.85"
        />
        <path
          d="M85,80 C180,78 270,52 360,42 L360,80 Z"
          fill="#18234C"
        />
      </svg>
    </footer>
  );
}
