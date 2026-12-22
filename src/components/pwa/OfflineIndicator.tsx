import { useEffect, useState } from "react";
import { WifiOff } from "lucide-react";

export default function OfflineIndicator() {
  const [isOffline, setIsOffline] = useState(
    typeof navigator !== "undefined" ? !navigator.onLine : false
  );

  useEffect(() => {
    const goOnline = () => setIsOffline(false);
    const goOffline = () => setIsOffline(true);
    window.addEventListener("online", goOnline);
    window.addEventListener("offline", goOffline);
    return () => {
      window.removeEventListener("online", goOnline);
      window.removeEventListener("offline", goOffline);
    };
  }, []);

  if (!isOffline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom))] lg:bottom-5 left-1/2 -translate-x-1/2 z-[150] px-4 py-2.5 rounded-xl bg-[#212E61] text-white border border-[#CEA663] shadow-lg flex items-center gap-2.5 text-xs font-semibold max-w-[92vw]"
    >
      <WifiOff size={15} className="text-[#CEA663] shrink-0" />
      <span>Offline mode: saved pages remain available until internet returns.</span>
    </div>
  );
}
