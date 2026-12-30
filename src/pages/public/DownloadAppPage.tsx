import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import MainLayout from "../../components/layout/MainLayout";
import { SEOHead } from "../../components/SEOHead";
import { Button } from "../../components/ui/Button";
import PWAInstallButton from "../../components/pwa/PWAInstallButton";
import {
  ArrowRight,
  Bell,
  CheckCircle2,
  Copy,
  Check,
  Download,
  ExternalLink,
  GraduationCap,
  HeartHandshake,
  MessageCircle,
  ShieldCheck,
  Smartphone,
} from "lucide-react";
import appMobileShowcaseImg from "../../assets/images/app_mobile_showcase_1797170691840.jpg";

interface AppReleaseInfo {
  apkUrl: string;
  apkVersion: string;
  apkSizeLabel: string;
  releaseNotes: string;
  updatedAt?: string;
}

const WHATSAPP_NUMBER = "2348062146613";

export default function DownloadAppPage() {
  const [release, setRelease] = useState<AppReleaseInfo>({
    apkUrl: "",
    apkVersion: "v2.8.4",
    apkSizeLabel: "Android Package (.apk)",
    releaseNotes:
      "Official VACS Android app for caregivers, families, care supervisors, and Academy students.",
  });
  const [loadingRelease, setLoadingRelease] = useState(true);
  const [copiedLink, setCopiedLink] = useState(false);

  useEffect(() => {
    fetch("/api/app/release")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.release) {
          setRelease((prev) => ({ ...prev, ...data.release }));
        }
      })
      .catch(() => {})
      .finally(() => setLoadingRelease(false));
  }, []);

  const hasLiveApk =
    Boolean(release.apkUrl && release.apkUrl.trim()) &&
    (release.apkUrl.startsWith("https://") ||
      release.apkUrl.startsWith("http://") ||
      release.apkUrl.startsWith("/"));

  const shareUrl =
    typeof window !== "undefined"
      ? `${window.location.origin}/download`
      : "https://visitingangels.com.ng/download";

  const whatsappCareHref = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(
    "Hello VACS Care Desk, I would like to arrange non-medical home care support for a loved one."
  )}`;

  const whatsappAcademyHref = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(
    "Hello VACS Academy, I want details on enrolling in caregiver certification training."
  )}`;

  const whatsappShareHref = `https://wa.me/?text=${encodeURIComponent(
    `Explore Visiting Angels Caregivers Solutions (VACS) Nigeria: Home Care & Caregiver Training Academy. Get the app here: ${shareUrl}`
  )}`;

  const handleCopyDownloadLink = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2200);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <MainLayout>
      <SEOHead
        title="Download VACS App & Official WhatsApp | Home Care & Academy"
        description="Install the standalone VACS web app or connect directly on WhatsApp for structured non-medical home care and certified VACS E-Academy training."
        canonicalPath="/download"
        schema={{
          "@type": "SoftwareApplication",
          name: "VACS Mobile App | Visiting Angels Caregivers Solutions",
          applicationCategory: "LifestyleApplication",
          operatingSystem: "Android, iOS, Web",
          description:
            "Structured, supervised non-medical home care coordination, family alerts, and certified VACS E-Academy training portal.",
        }}
      />

      <div className="min-h-dvh bg-[#F7F8FA] pt-20 sm:pt-24 lg:pt-32 pb-16 px-4 sm:px-6 lg:px-8 font-sans text-[#263044]">
        <div className="max-w-7xl mx-auto space-y-12">
          {/* Hero Row */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-7 space-y-4">
              <p className="text-xs font-bold uppercase tracking-wider text-[#86602B]">
                VACS Mobile App &amp; WhatsApp Desk
              </p>
              <h1 className="text-[clamp(1.9rem,4vw,3.1rem)] font-extrabold text-[#212E61] tracking-tight leading-tight">
                Carry VACS Home Care &amp; Training Academy in Your Pocket
              </h1>
              <p className="text-[15px] sm:text-base text-[#667085] leading-relaxed max-w-2xl">
                Install the standalone VACS app on Android or iPhone in seconds without browser clutter, or reach our care desk and VACS E-Academy admissions on WhatsApp in one tap.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-2">
                <a
                  href={whatsappCareHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-2 min-h-[46px] px-5 rounded-xl bg-[#0F766E] hover:bg-[#0D5F58] text-white text-sm font-bold transition-colors shadow-xs"
                >
                  <MessageCircle size={18} />
                  <span>Chat Care Desk on WhatsApp</span>
                </a>
                <a
                  href={whatsappShareHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-2 min-h-[46px] px-5 rounded-xl bg-white border border-[#E6EAF0] hover:border-[#212E61] text-[#212E61] text-sm font-semibold transition-colors"
                >
                  <ExternalLink size={16} />
                  <span>Share Link on WhatsApp</span>
                </a>
                <button
                  type="button"
                  onClick={handleCopyDownloadLink}
                  className="inline-flex items-center justify-center gap-2 min-h-[46px] px-4 rounded-xl bg-white border border-[#E6EAF0] hover:border-[#212E61] text-[#212E61] text-sm font-semibold transition-colors cursor-pointer"
                >
                  {copiedLink ? (
                    <>
                      <Check size={16} className="text-[#065F46]" />
                      <span>Link Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy size={16} />
                      <span>Copy App Link</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            <div className="lg:col-span-5">
              <div className="rounded-2xl overflow-hidden border border-[#E6EAF0] bg-white shadow-md">
                <div className="aspect-[16/10] w-full overflow-hidden">
                  <img
                    src={appMobileShowcaseImg}
                    alt="Family member checking daily home care updates on the VACS mobile app"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="p-4 bg-white border-t border-[#E6EAF0] flex items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-bold text-[#212E61]">
                      VACS Care &amp; Academy App
                    </p>
                    <p className="text-xs text-[#667085]">
                      Family alerts, shift timers &amp; study lessons
                    </p>
                  </div>
                  <span className="px-2.5 py-1 rounded-md bg-[#EEF6F6] text-[#0F4C5C] text-xs font-bold tabular-nums shrink-0">
                    {release.apkVersion || "v2.8.4"}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* 3-Column App & WhatsApp Cards */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {/* Card 1: Direct Android APK */}
            <div className="bg-white border border-[#E6EAF0] rounded-2xl p-6 flex flex-col justify-between gap-6 shadow-xs">
              <div className="space-y-4">
                <div className="w-12 h-12 rounded-xl bg-[#212E61] text-[#CEA663] flex items-center justify-center">
                  <Download size={22} />
                </div>
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-lg font-bold text-[#212E61]">
                      Android APK Package
                    </h2>
                    <span
                      className={`px-2.5 py-0.5 rounded-md text-xs font-semibold ${
                        hasLiveApk
                          ? "bg-[#D1FAE5] text-[#065F46]"
                          : "bg-[#EEF6F6] text-[#0F4C5C]"
                      }`}
                    >
                      {loadingRelease
                        ? "Checking..."
                        : hasLiveApk
                          ? "Ready"
                          : "Coming Soon"}
                    </span>
                  </div>
                  <p className="text-sm text-[#667085] leading-relaxed">
                    {hasLiveApk
                      ? release.releaseNotes
                      : "Our dedicated Android install package is coming soon. In the meantime, use our standalone web app for the exact same full-screen experience on Android and iPhone."}
                  </p>
                </div>

                <ul className="space-y-2 text-xs text-[#263044] pt-2 border-t border-[#E6EAF0]">
                  <li className="flex items-center gap-2">
                    <CheckCircle2 size={14} className="text-[#065F46] shrink-0" />
                    <span>Runs natively as its own Android app icon</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <CheckCircle2 size={14} className="text-[#065F46] shrink-0" />
                    <span>Supports caregiver camera check-ins &amp; shift timers</span>
                  </li>
                </ul>
              </div>

              {hasLiveApk ? (
                <a
                  href={release.apkUrl}
                  download="vacs-care-app.apk"
                  className="w-full min-h-[46px] rounded-xl bg-[#212E61] hover:bg-[#1A2550] text-white text-sm font-bold flex items-center justify-center gap-2 transition-colors"
                >
                  <Download size={17} />
                  <span>Download Android APK ({release.apkVersion})</span>
                </a>
              ) : (
                <div className="space-y-2.5">
                  <div className="w-full min-h-[46px] px-4 py-2.5 rounded-xl bg-[#EEF6F6] border border-[#A3C7CF] text-[#0F4C5C] text-xs font-bold flex items-center justify-center text-center leading-snug">
                    Android App Coming Soon — Use Standalone Web App Today
                  </div>
                  <p className="text-[11px] text-[#667085] text-center">
                    Tap &ldquo;Install VACS App Now&rdquo; beside this card to add VACS straight to your home screen.
                  </p>
                </div>
              )}
            </div>

            {/* Card 2: Standalone Device Install */}
            <div className="bg-white border-2 border-[#212E61] rounded-2xl p-6 flex flex-col justify-between gap-6 shadow-sm">
              <div className="space-y-4">
                <div className="w-12 h-12 rounded-xl bg-[#EEF6F6] text-[#212E61] flex items-center justify-center">
                  <Smartphone size={22} />
                </div>
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-lg font-bold text-[#212E61]">
                      Install Standalone App
                    </h2>
                    <span className="px-2.5 py-0.5 rounded-md text-xs font-semibold bg-[#D1FAE5] text-[#065F46]">
                      Live Now
                    </span>
                  </div>
                  <p className="text-sm text-[#667085] leading-relaxed">
                    Installs directly onto Android or iPhone as a full-screen VACS app icon without address bars, with offline access to saved care views.
                  </p>
                </div>

                <ul className="space-y-2 text-xs text-[#263044] pt-2 border-t border-[#E6EAF0]">
                  <li className="flex items-center gap-2">
                    <CheckCircle2 size={14} className="text-[#065F46] shrink-0" />
                    <span>Works on Android &amp; iPhone/iPad (Safari)</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <CheckCircle2 size={14} className="text-[#065F46] shrink-0" />
                    <span>Instant updates with zero manual re-downloads</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <CheckCircle2 size={14} className="text-[#065F46] shrink-0" />
                    <span>Offline warning &amp; cached page protection</span>
                  </li>
                </ul>
              </div>

              <PWAInstallButton label="Install VACS App Now" />
            </div>

            {/* Card 3: Official WhatsApp Channels */}
            <div className="bg-[#212E61] text-white rounded-2xl p-6 flex flex-col justify-between gap-6 shadow-xs">
              <div className="space-y-4">
                <div className="w-12 h-12 rounded-xl bg-white/10 text-[#CEA663] flex items-center justify-center">
                  <MessageCircle size={22} />
                </div>
                <div className="space-y-1.5">
                  <h2 className="text-lg font-bold text-white">
                    Official WhatsApp Channels
                  </h2>
                  <p className="text-sm text-[#E6EAF0]/85 leading-relaxed">
                    Reach our Owerri care team or Training Academy admissions straight on WhatsApp (+234 806 214 6613).
                  </p>
                </div>

                <div className="space-y-2.5 pt-2 border-t border-white/15">
                  <a
                    href={whatsappCareHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-between gap-2 p-3 rounded-xl bg-white/10 hover:bg-white/15 transition-colors text-xs font-semibold"
                  >
                    <span className="flex items-center gap-2">
                      <HeartHandshake size={16} className="text-[#CEA663]" />
                      <span>Family Home Care Desk</span>
                    </span>
                    <ArrowRight size={14} />
                  </a>
                  <a
                    href={whatsappAcademyHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-between gap-2 p-3 rounded-xl bg-white/10 hover:bg-white/15 transition-colors text-xs font-semibold"
                  >
                    <span className="flex items-center gap-2">
                      <GraduationCap size={16} className="text-[#CEA663]" />
                      <span>VACS Training Academy Desk</span>
                    </span>
                    <ArrowRight size={14} />
                  </a>
                </div>
              </div>

              <a
                href={whatsappShareHref}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full min-h-[46px] rounded-xl bg-[#CEA663] hover:bg-[#b88f4d] text-[#212E61] text-sm font-bold flex items-center justify-center gap-2 transition-colors"
              >
                <MessageCircle size={17} />
                <span>Send VACS App to WhatsApp</span>
              </a>
            </div>
          </div>

          {/* Family Guardian Notifications Preview Strip */}
          <div className="bg-white border border-[#E6EAF0] rounded-2xl p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="flex items-start gap-4 max-w-2xl">
              <div className="w-12 h-12 rounded-xl bg-[#F7F0E4] text-[#86602B] flex items-center justify-center shrink-0">
                <Bell size={22} />
              </div>
              <div className="space-y-1.5">
                <h3 className="text-lg font-bold text-[#212E61]">
                  How Families &amp; Guardians Receive Live Updates
                </h3>
                <p className="text-sm text-[#667085] leading-relaxed">
                  Inside the Client &amp; Guardian Portal, you can open your live Care Alerts inbox, inspect nurse-reviewed daily wellness notes, and choose your notification preferences for shift arrival, meals, and billing.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap gap-3 shrink-0">
              <Link to="/client-login">
                <Button className="min-h-[44px] rounded-xl gap-2">
                  <ShieldCheck size={16} />
                  <span>Client &amp; Guardian Login</span>
                </Button>
              </Link>
              <Link to="/academy">
                <Button variant="outline" className="min-h-[44px] rounded-xl">
                  Visit Training Academy
                </Button>
              </Link>
            </div>
          </div>
        </div>
      </div>
    </MainLayout>
  );
}
