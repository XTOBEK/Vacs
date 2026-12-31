import React, { useState } from "react";
import { Check, Copy, FileText, KeyRound, ShieldCheck, UserCheck } from "lucide-react";
import ProfileKycModule from "../care/ProfileKycModule";
import SecuritySettings from "./SecuritySettings";
import { AccountPasswordModal } from "../auth/AccountPasswordModal";
import { Button } from "../ui/Button";

interface AdminProfileSettingsViewProps {
  user: any;
  roleMode: "SUPERADMIN" | "COORDINATOR" | "HR" | "RN" | "HM";
  roleTitle: string;
  portalPath: string;
  scopeLabel?: string;
}

type AdminProfileTab = "profile" | "resume" | "security";

export default function AdminProfileSettingsView({
  user,
  roleMode,
  roleTitle,
  portalPath,
  scopeLabel,
}: AdminProfileSettingsViewProps) {
  const [tab, setTab] = useState<AdminProfileTab>("profile");
  const [copiedLink, setCopiedLink] = useState(false);
  const [passwordModalOpen, setPasswordModalOpen] = useState(false);

  const origin =
    typeof window !== "undefined" ? window.location.origin : "https://visitingangels.com.ng";
  const portalUrl = `${origin}${portalPath}`;

  const handleCopyPortalLink = async () => {
    try {
      await navigator.clipboard.writeText(portalUrl);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 2200);
    } catch {
      setCopiedLink(false);
    }
  };

  const tabs: Array<{ id: AdminProfileTab; label: string; icon: any }> = [
    { id: "profile", label: "Profile, Photo & Bank", icon: UserCheck },
    { id: "resume", label: "CV / Resume", icon: FileText },
    { id: "security", label: "Security & Password", icon: ShieldCheck },
  ];

  return (
    <div className="space-y-6 font-sans">
      {/* Header Summary Card */}
      <div className="bg-white border border-[#E6EAF0] rounded-2xl p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1 min-w-0">
          <h1 className="text-2xl font-bold text-[#212E61] tracking-tight">
            My Profile &amp; Resume Settings
          </h1>
          <p className="text-sm text-[#667085] break-words">
            {roleTitle}
            {scopeLabel ? ` · ${scopeLabel}` : ""} · {user?.email || "Signed-in account"}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setPasswordModalOpen(true)}
            className="h-10 px-4 rounded-xl text-xs font-semibold gap-1.5"
          >
            <KeyRound size={14} />
            <span>Change Password</span>
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleCopyPortalLink}
            className="h-10 px-4 rounded-xl text-xs font-semibold gap-1.5"
          >
            {copiedLink ? <Check size={14} className="text-[#065F46]" /> : <Copy size={14} />}
            <span>{copiedLink ? "Portal Link Copied" : "Copy My Login Link"}</span>
          </Button>
        </div>
      </div>

      {/* Section Tabs */}
      <div className="flex flex-wrap gap-1.5 p-1.5 bg-[#F1F5F9] rounded-xl w-fit max-w-full">
        {tabs.map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`inline-flex items-center gap-2 px-4 py-2.5 min-h-[42px] rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                active
                  ? "bg-[#212E61] text-white shadow-sm"
                  : "text-[#667085] hover:text-[#212E61] hover:bg-white/70"
              }`}
            >
              <Icon size={15} />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {/* Content */}
      {tab === "profile" && (
        <ProfileKycModule
          key="self-profile"
          user={user}
          mode={roleMode}
          selfOnly={true}
          initialTab="personal"
        />
      )}

      {tab === "resume" && (
        <ProfileKycModule
          key="self-resume"
          user={user}
          mode={roleMode}
          selfOnly={true}
          initialTab="academics"
        />
      )}

      {tab === "security" && (
        <div className="space-y-4">
          <div className="bg-white border border-[#E6EAF0] rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-[#212E61]">Account Password</h2>
              <p className="text-xs text-[#667085] mt-0.5">
                Update your sign-in password or send a reset link to {user?.email}.
              </p>
            </div>
            <Button
              type="button"
              onClick={() => setPasswordModalOpen(true)}
              className="h-10 px-5 rounded-xl text-xs font-semibold shrink-0"
            >
              Update Password
            </Button>
          </div>
          <SecuritySettings currentUserProfile={user} />
        </div>
      )}

      <AccountPasswordModal
        isOpen={passwordModalOpen}
        user={user}
        onClose={() => setPasswordModalOpen(false)}
      />
    </div>
  );
}
