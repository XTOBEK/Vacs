import React, { useState } from "react";
import { CheckCircle2, Download, Share, Smartphone } from "lucide-react";
import { usePWAInstall } from "../../hooks/usePWAInstall";
import { Button } from "../ui/Button";

interface PWAInstallButtonProps {
  className?: string;
  label?: string;
}

export default function PWAInstallButton({
  className,
  label = "Install VACS App on Device",
}: PWAInstallButtonProps) {
  const { canPromptInstall, isInstalled, isIOS, promptInstall } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    return (
      <div className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#D1FAE5] border border-[#A7F3D0] text-[#065F46] text-xs font-bold">
        <CheckCircle2 size={16} />
        <span>VACS App Installed on This Device</span>
      </div>
    );
  }

  const handleClick = async () => {
    if (canPromptInstall) {
      const result = await promptInstall();
      if (result === "unavailable") {
        setShowGuide(true);
      }
      return;
    }
    setShowGuide((prev) => !prev);
  };

  return (
    <div className="space-y-3">
      <Button
        type="button"
        onClick={handleClick}
        className={className || "w-full min-h-[46px] rounded-xl gap-2"}
      >
        {canPromptInstall ? <Download size={17} /> : <Smartphone size={17} />}
        <span>{label}</span>
      </Button>

      {showGuide && (
        <div className="p-4 rounded-xl bg-[#EEF6F6] border border-[#A3C7CF] text-xs text-[#263044] space-y-2">
          {isIOS ? (
            <>
              <p className="font-bold text-[#212E61] flex items-center gap-1.5">
                <Share size={14} /> iPhone &amp; iPad Steps (Safari)
              </p>
              <p className="leading-relaxed">
                Tap the <strong>Share</strong> icon at the bottom of Safari, then select{" "}
                <strong>Add to Home Screen</strong>. VACS opens full-screen like a dedicated app.
              </p>
            </>
          ) : (
            <>
              <p className="font-bold text-[#212E61]">Standalone App Install</p>
              <p className="leading-relaxed">
                Open your mobile browser menu and tap <strong>Install app</strong> (or use our direct Android APK option below once published by Super Admin) to run VACS outside browser tabs.
              </p>
            </>
          )}
        </div>
      )}
    </div>
  );
}
