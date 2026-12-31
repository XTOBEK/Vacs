import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Mail, MapPin, Phone, CheckCircle2, MessageCircle, Smartphone } from "lucide-react";
import { doc, onSnapshot } from "firebase/firestore";
import { db, handleFirestoreError, OperationType } from "../../lib/firebase";
import Logo from "../ui/Logo";
import SocialPlatformIcon from "../common/SocialPlatformIcon";
import { sanitizeCmsBranding, sanitizeCmsContact } from "../../lib/cmsDefaults";
import {
  buildPublicSocialMediaList,
  type PublicSocialMediaAccount,
} from "../../lib/socialPlatforms";
import { safeParseJson } from "../../lib/safeJson";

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
  const [socialLinks, setSocialLinks] = useState<PublicSocialMediaAccount[]>([]);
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

  useEffect(() => {
    const unsub = onSnapshot(
      doc(db, "cms", "social_media"),
      (snap) => {
        if (snap.exists()) {
          const data = snap.data();
          setSocialLinks(buildPublicSocialMediaList(data?.accounts));
        } else {
          setSocialLinks([]);
        }
      },
      () => {
        setSocialLinks([]);
      }
    );
    return unsub;
  }, []);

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
      const data = await safeParseJson(res);
      if (!res.ok) throw new Error(data.error || "Could not subscribe.");
      setNewsFeedback({
        type: "ok",
        text: "Subscribed! Check your inbox for VACS care tips.",
      });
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

  const whatsappHref =
    "https://wa.me/2348062146613?text=Hello%20VACS%20Support%2C%20I%20would%20like%20assistance.";

  return (
    <footer className="bg-[#212E61] text-white border-t border-white/10 relative overflow-hidden">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-8 sm:pt-10 pb-[max(2rem,env(safe-area-inset-bottom))] relative z-10">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-7 items-start">
          {/* Column 1: Brand Summary & Official Links */}
          <div className="lg:col-span-3 space-y-3">
            <Link to="/" className="inline-flex items-center">
              <Logo
                size="md"
                inverted
                showWordmark
                subtitle="Caregivers Solutions"
                customUrl={cleanBranding.logoUrl}
              />
            </Link>
            <p className="text-xs sm:text-sm text-[#E6EAF0]/85 leading-snug max-w-xs">
              {tagline}
            </p>
            <div className="flex flex-wrap items-center gap-2 pt-0.5">
              <Link
                to="/download"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#CEA663] text-[#212E61] text-xs font-bold hover:bg-[#C1964F] transition-colors"
              >
                <Smartphone size={13} />
                <span>Get App &amp; APK</span>
              </Link>
              <a
                href={whatsappHref}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 border border-white/15 text-white text-xs font-semibold hover:bg-white/20 transition-colors"
              >
                <MessageCircle size={13} className="text-[#CEA663]" />
                <span>WhatsApp</span>
              </a>
            </div>
            {socialLinks.length > 0 && (
              <div className="pt-1 space-y-1.5">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#CEA663]">
                  Follow VACS
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  {socialLinks.map((acc) => (
                    <a
                      key={acc.id}
                      href={acc.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={`VACS on ${acc.label}`}
                      title={acc.handle ? `${acc.label} (${acc.handle})` : acc.label}
                      className="w-9 h-9 rounded-full bg-white/10 border border-white/15 flex items-center justify-center text-white hover:bg-[#CEA663] hover:text-[#212E61] transition-colors"
                    >
                      <SocialPlatformIcon platform={acc.platform} size={16} tone="current" />
                    </a>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Columns 2 & 3: Structured 2-Column Compact Link Table on Mobile + Desktop */}
          <div className="lg:col-span-4 grid grid-cols-2 gap-4 sm:gap-6 border-y border-white/10 py-4 lg:border-y-0 lg:py-0">
            <div className="space-y-2">
              <h3 className="text-[11px] font-bold uppercase tracking-wider text-[#CEA663]">
                Care &amp; School
              </h3>
              <ul className="space-y-0.5 text-xs sm:text-sm text-[#E6EAF0]/90">
                <li>
                  <Link to="/about" className="hover:text-[#CEA663] transition-colors inline-flex items-center py-1.5">
                    About Us
                  </Link>
                </li>
                <li>
                  <Link to="/services" className="hover:text-[#CEA663] transition-colors inline-flex items-center py-1.5">
                    Home Care Services
                  </Link>
                </li>
                <li>
                  <Link to="/plans" className="hover:text-[#CEA663] transition-colors inline-flex items-center py-1.5">
                    Care Plans
                  </Link>
                </li>
                <li>
                  <Link to="/academy" className="hover:text-[#CEA663] transition-colors inline-flex items-center py-1.5">
                    Training Academy
                  </Link>
                </li>
                <li>
                  <Link to="/login/student" className="hover:text-[#CEA663] transition-colors inline-flex items-center py-1.5 font-semibold text-white">
                    Student Login
                  </Link>
                </li>
                <li>
                  <Link to="/verify-certificate" className="hover:text-[#CEA663] transition-colors inline-flex items-center py-1.5">
                    Verify Certificate
                  </Link>
                </li>
                <li>
                  <Link to="/careers" className="hover:text-[#CEA663] transition-colors inline-flex items-center py-1.5">
                    Careers
                  </Link>
                </li>
                <li>
                  <Link to="/download" className="hover:text-[#CEA663] transition-colors inline-flex items-center py-1.5 font-semibold text-white">
                    App &amp; WhatsApp
                  </Link>
                </li>
              </ul>
            </div>

            <div className="space-y-2">
              <h3 className="text-[11px] font-bold uppercase tracking-wider text-[#CEA663]">
                Client &amp; Desk
              </h3>
              <ul className="space-y-0.5 text-xs sm:text-sm text-[#E6EAF0]/90">
                <li>
                  <Link to="/client-login" className="hover:text-[#CEA663] transition-colors inline-flex items-center py-1.5 font-semibold text-white">
                    Client Login
                  </Link>
                </li>
                <li>
                  <Link to="/enroll" className="hover:text-[#CEA663] transition-colors inline-flex items-center py-1.5">
                    Client Signup
                  </Link>
                </li>
                <li>
                  <Link to="/verify-id" className="hover:text-[#CEA663] transition-colors inline-flex items-center py-1.5">
                    Verify Staff / Student ID
                  </Link>
                </li>
                <li>
                  <Link to="/faq" className="hover:text-[#CEA663] transition-colors inline-flex items-center py-1.5">
                    Help &amp; FAQ
                  </Link>
                </li>
                <li>
                  <Link to="/new-owerri" className="hover:text-[#CEA663] transition-colors inline-flex items-center py-1.5">
                    New Owerri Office
                  </Link>
                </li>
                <li>
                  <Link to="/contact" className="hover:text-[#CEA663] transition-colors inline-flex items-center py-1.5">
                    Contact Desk
                  </Link>
                </li>
              </ul>
            </div>
          </div>

          {/* Columns 4 & 5: Compact Contact + Newsletter */}
          <div className="lg:col-span-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-5">
            <div className="space-y-2">
              <h3 className="text-[11px] font-bold uppercase tracking-wider text-[#CEA663]">
                New Owerri Head Office
              </h3>
              <ul className="space-y-1.5 text-xs text-[#E6EAF0]/90">
                <li className="flex items-start gap-2">
                  <MapPin size={14} className="text-[#CEA663] shrink-0 mt-0.5" />
                  <span>{address}</span>
                </li>
                <li className="flex flex-wrap items-center gap-x-4 gap-y-1">
                  <a
                    href={telHref}
                    className="inline-flex items-center gap-1.5 hover:text-[#CEA663] transition-colors"
                  >
                    <Phone size={14} className="text-[#CEA663] shrink-0" />
                    <span className="tabular-nums">{rawPhone}</span>
                  </a>
                  <a
                    href={`mailto:${email}`}
                    className="inline-flex items-center gap-1.5 hover:text-[#CEA663] transition-colors break-words min-w-0"
                  >
                    <Mail size={14} className="text-[#CEA663] shrink-0" />
                    <span>{email}</span>
                  </a>
                </li>
              </ul>
            </div>

            <div className="space-y-2">
              <h3 className="text-[11px] font-bold uppercase tracking-wider text-[#CEA663]">
                Care Tips Newsletter
              </h3>
              <form onSubmit={handleSubscribe} className="flex flex-col min-[380px]:flex-row items-stretch rounded-xl overflow-hidden bg-white p-1 gap-1 shadow-sm">
                <label htmlFor="footer-newsletter-email" className="sr-only">
                  Your Email Address
                </label>
                <input
                  id="footer-newsletter-email"
                  type="email"
                  value={newsletterEmail}
                  onChange={(e) => setNewsletterEmail(e.target.value)}
                  placeholder="Enter email for care updates"
                  className="flex-1 min-w-0 min-h-[42px] px-3 py-2 text-xs text-[#263044] placeholder:text-[#667085] bg-transparent outline-none"
                />
                <button
                  type="submit"
                  disabled={submittingNews}
                  className="min-h-[42px] px-4 py-2 rounded-lg bg-[#CEA663] text-[#212E61] text-xs font-bold hover:bg-[#C1964F] transition-colors cursor-pointer shrink-0 disabled:opacity-60"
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
                  {newsFeedback.type === "ok" && <CheckCircle2 size={13} />}
                  <span>{newsFeedback.text}</span>
                </p>
              )}
            </div>
          </div>
        </div>

        {/* Compact Non-Medical Notice + Copyright Bar */}
        <div className="mt-6 pt-4 border-t border-white/15 flex flex-col md:flex-row items-center justify-between gap-3 text-[11px] text-[#E6EAF0]/80">
          <p className="text-center md:text-left max-w-2xl">
            <strong className="text-[#CEA663]">Non-Medical Care:</strong> VACS provides daily home support and caregiver training. We do not provide hospital or medical diagnosis services.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3 shrink-0">
            <span>&copy; {currentYear} {orgName}</span>
            <Link to="/faq" className="hover:text-[#CEA663] transition-colors">
              FAQ
            </Link>
            <Link to="/privacy" className="hover:text-[#CEA663] transition-colors">
              Privacy
            </Link>
            <Link to="/terms" className="hover:text-[#CEA663] transition-colors">
              Terms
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
