import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  Download,
  Lock,
  Smartphone,
  FileBadge,
  ShieldAlert,
  Clock,
  ExternalLink,
  MessageCircle,
  CheckCircle2,
} from "lucide-react";
import { Button } from "../ui/Button";
import { cn } from "../../lib/utils";
import { doc, getDoc } from "firebase/firestore";
import { db } from "../../lib/firebase";
import { usePWAInstall } from "../../hooks/usePWAInstall";

interface DownloadCenterProps {
  role: "admin" | "rn" | "caregiver" | "client";
  userData?: {
    tenure_days?: number;
    kit_status?: "VERIFIED" | "PENDING" | "MISSING";
    payment_status?: "PAID" | "UNPAID";
    role?: string;
    fullName?: string;
  };
}

export default function AppDownloadCenter({ role, userData }: DownloadCenterProps) {
  const hasMetTenure = (userData?.tenure_days || 0) >= 180;
  const isKitVerified = userData?.kit_status === "VERIFIED";
  const isPaid = userData?.payment_status === "PAID";
  const { canPromptInstall, isInstalled, promptInstall } = usePWAInstall();
  const [apkUrl, setApkUrl] = useState("");
  const [apkVersion, setApkVersion] = useState("v2.8.4");
  const [installNotice, setInstallNotice] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetch("/api/app/release")
      .then(async (res) => {
        const ct = String(res.headers.get("content-type") || "").toLowerCase();
        if (!res.ok || !ct.includes("application/json")) return null;
        return res.json().catch(() => null);
      })
      .then(async (data) => {
        if (!active) return;
        if (data?.release?.apkUrl) {
          setApkUrl(String(data.release.apkUrl).trim());
          if (data?.release?.apkVersion) setApkVersion(String(data.release.apkVersion).trim());
          return;
        }
        const snap = await getDoc(doc(db, "config", "app_release")).catch(() => null);
        if (active && snap?.exists()) {
          const fsData = snap.data() as any;
          if (fsData?.apkUrl) setApkUrl(String(fsData.apkUrl).trim());
          if (fsData?.apkVersion) setApkVersion(String(fsData.apkVersion).trim());
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const handleInstallMobile = async () => {
    if (apkUrl) {
      const link = document.createElement("a");
      link.href = apkUrl;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.download = `vacs-app-${apkVersion || "latest"}.apk`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      return;
    }
    if (canPromptInstall) {
      const outcome = await promptInstall();
      if (outcome === "accepted") {
        setInstallNotice("VACS app installation started on your device.");
        return;
      }
    }
    setInstallNotice(
      "Signed Android APK is pending upload by Super Admin. Open the Download App page to install the standalone mobile app."
    );
  };

  const downloadGuideDocument = (title: string, lines: string[], filename: string) => {
    const content = [title, "=".repeat(title.length), ...lines].join("\n\n");
    const blob = new Blob([content], { type: "text/plain;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="bg-white rounded-2xl border border-[#E6EAF0] shadow-xs overflow-hidden font-sans">
      <div className="p-6 sm:p-8 border-b border-[#E6EAF0] bg-[#F7F8FA]">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-[#86602B] mb-1 block">
              VACS Apps &amp; Guides
            </span>
            <h3 className="text-2xl font-bold text-[#212E61] tracking-tight">
              Apps, APK &amp; Documents
            </h3>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <Link
              to="/download"
              className="px-3.5 py-2 rounded-xl bg-[#212E61] text-white text-xs font-bold hover:bg-[#1A2550] transition-colors inline-flex items-center gap-1.5"
            >
              <Smartphone size={14} />
              <span>App &amp; WhatsApp Hub</span>
            </Link>
            <div className="flex items-center gap-2.5 px-4 py-2 bg-white rounded-xl border border-[#E6EAF0] shadow-xs">
              <div className="w-2 h-2 rounded-full bg-emerald-500" />
              <span className="text-xs font-semibold text-[#667085]">Access Level:</span>
              <span className="text-xs font-bold uppercase text-[#212E61]">{role}</span>
            </div>
          </div>
        </div>
      </div>

      {installNotice && (
        <div className="mx-6 sm:mx-8 mt-6 p-3.5 rounded-xl bg-[#EEF6F6] border border-[#A3C7CF] text-xs font-semibold text-[#212E61] flex items-center justify-between gap-3">
          <span>{installNotice}</span>
          <Link to="/download" className="underline shrink-0 font-bold">
            Open Download Page
          </Link>
        </div>
      )}

      <div className="p-6 sm:p-8 grid md:grid-cols-2 lg:grid-cols-3 gap-6">
        <DownloadCard
          icon={<Smartphone size={28} />}
          title={apkUrl ? "VACS Android APK" : "VACS Mobile App"}
          version={apkVersion}
          description={
            apkUrl
              ? "Download the official signed Android APK file directly to your phone."
              : isInstalled
                ? "The standalone VACS app is installed on this device."
                : "Install the standalone VACS app on Android or iPhone, or download the APK when published."
          }
          type={apkUrl ? "Android APK" : "Mobile App"}
          status={apkUrl || isInstalled ? "Ready" : canPromptInstall ? "Installable" : "Guide"}
          actionLabel={
            apkUrl
              ? "Download APK"
              : isInstalled
                ? "App Installed"
                : canPromptInstall
                  ? "Install App"
                  : "Open Download Hub"
          }
          onAction={handleInstallMobile}
        />

        {role === "caregiver" && (
          <>
            <CertificationCard
              title="Tier 1 (PCA) Certificate"
              isGlobal={false}
              isLocked={!isKitVerified}
              reason={!isKitVerified ? "Care Kit Verification Required" : ""}
              details="Starter home care certificate for active VACS caregivers."
              onDownload={() =>
                downloadGuideDocument(
                  "VACS Tier 1 (PCA) Certificate Record",
                  [
                    `Holder: ${userData?.fullName || "VACS Caregiver"}`,
                    "Rank: Personal Care Assistant (PCA)",
                    "Verify authenticity anytime at https://visitingangels.com.ng/verify-certificate",
                  ],
                  "vacs-pca-certificate-record.txt"
                )
              }
            />
            <CertificationCard
              title="Tier 3 (SCA) Certificate"
              isGlobal={true}
              isLocked={!hasMetTenure || !isPaid || !isKitVerified}
              reason={
                !hasMetTenure
                  ? "6 Months Active Service Required"
                  : !isPaid
                    ? "Training Fee Pending"
                    : "Care Kit Verification Required"
              }
              details="Senior Care Assistant certificate for full-time and live-in work."
              onDownload={() =>
                downloadGuideDocument(
                  "VACS Tier 3 (SCA) Certificate Record",
                  [
                    `Holder: ${userData?.fullName || "VACS Caregiver"}`,
                    "Rank: Senior Care Assistant I (SCA I)",
                    "Verify authenticity anytime at https://visitingangels.com.ng/verify-certificate",
                  ],
                  "vacs-sca-certificate-record.txt"
                )
              }
            />
          </>
        )}

        {role === "rn" && (
          <DownloadCard
            icon={<FileBadge size={28} />}
            title="RN Care Review Guide"
            version="2026.Q2"
            description="Registered Nurse care review standards and daily wellness check steps."
            type="RN Guide"
            status="Active"
            actionLabel="Download RN Guide"
            onAction={() =>
              downloadGuideDocument(
                "VACS RN Care Review Standard Guide",
                [
                  "1. Review all caregiver Shift Handover notes daily in WAT.",
                  "2. Escalate out-of-range Manual Wellness Readings (HCA upwards) immediately to the family Personal Nurse and Preferred Hospital.",
                  "3. Ensure PCA caregivers remain strictly within Tier 1 non-medical companionship & daily living scope.",
                ],
                "vacs-rn-care-review-guide.txt"
              )
            }
          />
        )}

        {role === "admin" && (
          <DownloadCard
            icon={<ShieldAlert size={28} />}
            title="Operations Handbook"
            version="v1.2"
            description="Branch guide for visit scheduling, care plan pricing, and family support."
            type="Coordinator Tools"
            status="Active"
            actionLabel="Download Handbook"
            onAction={() =>
              downloadGuideDocument(
                "VACS Branch Operations Handbook",
                [
                  "1. Verify two guarantors and NIN ID checks before activating caregiver shifts.",
                  "2. Enforce 7-day rotation cycles for 24-hour live-in Tier 4 and Tier 5 care.",
                  "3. Review care plan billing receipts and keep families updated on visit schedules.",
                ],
                "vacs-operations-handbook.txt"
              )
            }
          />
        )}

        <div className="bg-[#212E61] rounded-2xl p-6 sm:p-7 text-white relative overflow-hidden flex flex-col justify-between min-h-[260px]">
          <div className="relative z-10 space-y-3">
            <h4 className="text-xl font-bold tracking-tight">WhatsApp &amp; Phone Desk</h4>
            <p className="text-[#E6EAF0]/90 text-sm leading-relaxed">
              Need help during a visit or family care update? Reach our Owerri support desk on +234 806 214 6613.
            </p>
          </div>
          <div className="space-y-2.5 relative z-10">
            <a
              href="https://wa.me/2348062146613?text=Hello%20VACS%20Support%20Desk%2C%20I%20need%20help%20with%20my%20care%20account."
              target="_blank"
              rel="noopener noreferrer"
              className="w-full min-h-[42px] rounded-xl bg-[#CEA663] text-[#212E61] hover:bg-[#b88f4d] text-xs font-bold flex items-center justify-center gap-2 transition-colors duration-150"
            >
              <MessageCircle size={15} />
              <span>Chat on WhatsApp</span>
            </a>
            <a
              href="tel:+2348062146613"
              className="w-full min-h-[42px] rounded-xl bg-white text-[#212E61] hover:bg-[#F7F0E4] text-xs font-bold flex items-center justify-center transition-colors duration-150"
            >
              Call Owerri Support
            </a>
          </div>
          <Clock className="absolute -bottom-8 -right-8 w-40 h-40 text-white/5 -z-0" />
        </div>
      </div>
    </div>
  );
}

function DownloadCard({
  icon,
  title,
  version,
  description,
  type,
  status,
  actionLabel = "Download",
  onAction,
}: any) {
  return (
    <div className="p-6 sm:p-7 rounded-2xl border border-[#E6EAF0] bg-white hover:border-[#212E61]/40 hover:shadow-md transition-colors duration-150 group flex flex-col h-full">
      <div className="w-14 h-14 bg-[#EEF6F6] text-[#212E61] rounded-xl flex items-center justify-center mb-6 border border-[#E6EAF0] group-hover:bg-[#212E61] group-hover:text-white transition-colors duration-150">
        {icon}
      </div>
      <div className="flex-1">
        <div className="flex items-center justify-between gap-2 mb-3">
          <span className="text-xs font-semibold text-[#667085]">
            {type} &middot; {version}
          </span>
          <span className="text-xs font-semibold text-[#065F46] bg-[#D1FAE5] px-2.5 py-0.5 rounded-md inline-flex items-center gap-1">
            <CheckCircle2 size={12} />
            {status}
          </span>
        </div>
        <h4 className="text-lg font-bold text-[#212E61] mb-2">{title}</h4>
        <p className="text-sm text-[#667085] leading-relaxed mb-6">{description}</p>
      </div>
      <Button type="button" onClick={onAction} className="w-full rounded-xl gap-2">
        <Download size={16} /> {actionLabel}
      </Button>
    </div>
  );
}

function CertificationCard({
  title,
  isGlobal,
  isLocked,
  reason,
  details,
  onDownload,
}: any) {
  return (
    <div
      className={cn(
        "p-6 sm:p-7 rounded-2xl border relative flex flex-col h-full overflow-hidden",
        isLocked ? "bg-[#F7F8FA] border-[#E6EAF0]" : "bg-white border-[#CEA663] shadow-sm"
      )}
    >
      <div className="flex items-center justify-between mb-6">
        <div
          className={cn(
            "w-12 h-12 rounded-xl flex items-center justify-center",
            isLocked ? "bg-[#E6EAF0] text-[#667085]" : "bg-[#212E61] text-[#CEA663]"
          )}
        >
          {isLocked ? <Lock size={22} /> : <FileBadge size={22} />}
        </div>
        <span
          className={cn(
            "text-xs font-semibold px-2.5 py-1 rounded-md",
            isGlobal ? "bg-[#D1FAE5] text-[#065F46]" : "bg-[#212E61] text-white"
          )}
        >
          {isGlobal ? "Global Cert" : "VACS Only"}
        </span>
      </div>

      <div className="flex-1">
        <h4
          className={cn(
            "text-lg font-bold mb-2",
            isLocked ? "text-[#667085]" : "text-[#212E61]"
          )}
        >
          {title}
        </h4>
        <p className="text-xs font-semibold text-[#667085] mb-1">Certificate Details</p>
        <p className="text-sm text-[#667085] leading-relaxed mb-6">{details}</p>
      </div>

      {isLocked ? (
        <div className="space-y-3">
          <div className="p-3.5 bg-[#FEF3C7] border border-[#FDE68A] rounded-xl flex items-start gap-2.5">
            <ShieldAlert size={16} className="text-[#92400E] shrink-0 mt-0.5" />
            <p className="text-xs font-semibold text-[#92400E] leading-snug">{reason}</p>
          </div>
          <Button
            disabled
            className="w-full rounded-xl bg-[#E6EAF0] text-[#667085] border-none cursor-not-allowed"
          >
            Download Locked
          </Button>
        </div>
      ) : (
        <Button type="button" onClick={onDownload} className="w-full rounded-xl gap-2">
          <Download size={16} /> Download Certificate
        </Button>
      )}

      {isGlobal && !isLocked && (
        <div className="absolute top-0 right-0 p-4 opacity-5 pointer-events-none">
          <ExternalLink size={90} />
        </div>
      )}
    </div>
  );
}
