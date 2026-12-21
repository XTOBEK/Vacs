import React, { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Clock,
  GraduationCap,
  Heart,
  Lock,
  ShieldAlert,
  Thermometer,
  Wind,
  Zap,
} from "lucide-react";
import { addDoc, collection, doc, setDoc } from "firebase/firestore";
import { auth, db } from "../../lib/firebase";
import { Button } from "../ui/Button";
import { cn } from "../../lib/utils";
import { ActivityCountsMap } from "./ActivityTracker";
import { formatWatTime, getWatNowIso } from "../../lib/nigeriaTime";
import { deriveShiftFromTier } from "../../lib/vacsTypes";
import { getEffectiveAssignmentCapabilities } from "../../lib/caregiverCapabilities";

export interface WellnessValues {
  temp: string;
  hr: string;
  glucose: string;
  sys: string;
  dia: string;
  o2: string;
}

interface WellnessReadingsFormProps {
  user: any;
  activeShift?: any;
  assignedClient?: any;
  activityCounts?: ActivityCountsMap;
  onSaved?: (logRecord: any) => void;
}

const WELLNESS_FIELDS = [
  {
    key: "temp" as const,
    label: "Body Temp",
    unit: "°C",
    placeholder: "36.8",
    minNormal: 35.5,
    maxNormal: 37.8,
    step: "0.1",
    icon: Thermometer,
  },
  {
    key: "hr" as const,
    label: "Heart Rate",
    unit: "bpm",
    placeholder: "76",
    minNormal: 55,
    maxNormal: 105,
    step: "1",
    icon: Heart,
  },
  {
    key: "glucose" as const,
    label: "Glucose",
    unit: "mg/dL",
    placeholder: "105",
    minNormal: 70,
    maxNormal: 180,
    step: "1",
    icon: Zap,
  },
  {
    key: "sys" as const,
    label: "Systolic",
    unit: "mmHg",
    placeholder: "120",
    minNormal: 90,
    maxNormal: 150,
    step: "1",
    icon: Clock,
  },
  {
    key: "dia" as const,
    label: "Diastolic",
    unit: "mmHg",
    placeholder: "80",
    minNormal: 60,
    maxNormal: 95,
    step: "1",
    icon: Activity,
  },
  {
    key: "o2" as const,
    label: "Oxygen",
    unit: "%",
    placeholder: "98",
    minNormal: 94,
    maxNormal: 100,
    step: "1",
    icon: Wind,
  },
];

export function evaluateOutOfRange(values: WellnessValues): string[] {
  const flags: string[] = [];
  WELLNESS_FIELDS.forEach((f) => {
    const raw = values[f.key]?.trim();
    if (!raw) return;
    const num = Number(raw);
    if (Number.isNaN(num)) return;
    if (num < f.minNormal || num > f.maxNormal) {
      flags.push(
        `${f.label}: ${num} ${f.unit} (normal ${f.minNormal} to ${f.maxNormal} ${f.unit})`
      );
    }
  });
  return flags;
}

export default function WellnessReadingsForm({
  user,
  activeShift,
  assignedClient,
  activityCounts,
  onSaved,
}: WellnessReadingsFormProps) {
  const location = useLocation();
  const basePath = location.pathname.startsWith("/portal/caregiver")
    ? "/portal/caregiver"
    : "/admin/caregiver";
  const capabilities = getEffectiveAssignmentCapabilities(user, activeShift, assignedClient);

  const [values, setValues] = useState<WellnessValues>({
    temp: "",
    hr: "",
    glucose: "",
    sys: "",
    dia: "",
    o2: "",
  });
  const [mood, setMood] = useState<"Good" | "Fair" | "Low">("Good");
  const [appetite, setAppetite] = useState<"Good" | "Fair" | "Low">("Good");
  const [notes, setNotes] = useState("");
  const [flagConcern, setFlagConcern] = useState(false);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "ok" | "err";
    text: string;
  } | null>(null);
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(null);

  const clientName =
    activeShift?.clientName || assignedClient?.fullName || "Assigned Client";
  const clientId =
    activeShift?.clientId || assignedClient?.uid || assignedClient?.id || null;
  const tierMeta = deriveShiftFromTier(
    capabilities.effectiveClientTier || activeShift?.serviceTier || assignedClient?.serviceTier
  );

  useEffect(() => {
    setValues({ temp: "", hr: "", glucose: "", sys: "", dia: "", o2: "" });
    setMood("Good");
    setAppetite("Good");
    setNotes("");
    setFlagConcern(false);
    setFeedback(null);
    setLastSavedAt(null);
  }, [clientId]);

  if (!capabilities.canRecordManualVitals) {
    if (capabilities.manualVitalsBlockReason === "CLIENT_TIER_1") {
      return (
        <section
          id="wellness-readings-section"
          className="bg-white rounded-2xl border border-[#FDE68A] p-5 sm:p-6 space-y-4 scroll-mt-24"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3.5 min-w-0">
              <div className="w-11 h-11 rounded-xl bg-[#FEF3C7] border border-[#FDE68A] text-[#92400E] flex items-center justify-center shrink-0">
                <Lock size={20} />
              </div>
              <div className="space-y-1 min-w-0">
                <p className="text-xs font-bold uppercase tracking-wider text-[#92400E]">
                  Tier 1 Client Plan · Manual Wellness Off
                </p>
                <h3 className="text-base sm:text-lg font-bold text-[#212E61]">
                  Manual Wellness Entry Is Turned Off for {clientName}
                </h3>
                <p className="text-sm text-[#667085] leading-relaxed">
                  You hold {capabilities.rankLabel} rank, which allows Manual Wellness checks on Tier 2 and higher care plans. Because {clientName} is on a Tier 1 (Gentle Companionship / PCA) plan, Manual Wellness entry is turned off for this visit. Keep using Daily Care Activities and Shift Handover below.
                </p>
              </div>
            </div>
            <div className="px-3.5 py-2.5 rounded-xl bg-[#EEF6F6] border border-[#A3C7CF] text-xs font-bold text-[#0F4C5C] shrink-0 self-start sm:self-center">
              Tier 1 Cover Active
            </div>
          </div>
        </section>
      );
    }

    return (
      <section
        id="wellness-readings-section"
        className="bg-white rounded-2xl border border-[#E6EAF0] p-5 sm:p-6 space-y-4 scroll-mt-24"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5 min-w-0">
            <div className="w-11 h-11 rounded-xl bg-[#FEF3C7] border border-[#FDE68A] text-[#92400E] flex items-center justify-center shrink-0">
              <Lock size={20} />
            </div>
            <div className="space-y-1 min-w-0">
              <p className="text-xs font-bold uppercase tracking-wider text-[#92400E]">
                Unlocks at HCA (Tier 2 Care Plan)
              </p>
              <h3 className="text-base sm:text-lg font-bold text-[#212E61]">
                Manual Wellness Readings Are Reserved for HCA Staff &amp; Above
              </h3>
              <p className="text-sm text-[#667085] leading-relaxed">
                As a {capabilities.rankLabel}, your duties cover Tier 1 companionship, approved meals, Mind Jog games, light tidying, and shift handovers. Complete Home Care Assistant (HCA) training in the Academy to unlock Manual Wellness Readings.
              </p>
            </div>
          </div>
          <Link to={`${basePath}/academy`} className="shrink-0">
            <Button type="button" className="min-h-[44px] rounded-xl gap-2">
              <GraduationCap size={16} />
              <span>Upgrade in Academy</span>
            </Button>
          </Link>
        </div>
      </section>
    );
  }

  const outOfRangeFlags = evaluateOutOfRange(values);
  const hasAnyReading = (Object.values(values) as string[]).some(
    (v) => v.trim().length > 0
  );

  const handleSaveReadings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!capabilities.canRecordManualVitals) {
      setFeedback({
        type: "err",
        text:
          capabilities.manualVitalsBlockReason === "CLIENT_TIER_1"
            ? "Manual Wellness Entry is turned off because this client is on a Tier 1 (PCA) care plan."
            : "Manual Wellness Readings require Home Care Assistant (HCA) rank or higher.",
      });
      return;
    }
    if (!hasAnyReading && !notes.trim() && !flagConcern) {
      setFeedback({
        type: "err",
        text: "Please enter at least one wellness reading or shift observation note before saving.",
      });
      return;
    }

    const userId = auth.currentUser?.uid || user?.uid;
    if (!userId) return;

    setSaving(true);
    setFeedback(null);

    try {
      const nowIso = getWatNowIso();
      const nowWat = formatWatTime(nowIso, true);
      const logId = `LOG-${Date.now()}`;
      const completedActivityNames = activityCounts
        ? Object.entries(activityCounts)
            .filter(([, count]) => count > 0)
            .map(([name, count]) => `${name} (${count}x)`)
        : [];

      const payload = {
        id: logId,
        entryType: flagConcern
          ? "WELLNESS_CONCERN_LOG"
          : "WELLNESS_AND_CARE_LOG",
        vitals: {
          temp: values.temp ? Number(values.temp) : null,
          hr: values.hr ? Number(values.hr) : null,
          glucose: values.glucose ? Number(values.glucose) : null,
          sys: values.sys ? Number(values.sys) : null,
          dia: values.dia ? Number(values.dia) : null,
          o2: values.o2 ? Number(values.o2) : null,
        },
        mood,
        appetite,
        notes: notes.trim() || null,
        activities: completedActivityNames,
        activityCounts: activityCounts || {},
        outOfRangeFlags,
        flaggedToRn: outOfRangeFlags.length > 0 || flagConcern,
        timestamp: nowIso,
        watTimestamp: nowWat,
        clientName,
        clientId,
        caregiverId: userId,
        caregiverName:
          user?.fullName ||
          user?.full_name ||
          auth.currentUser?.email ||
          "Caregiver",
        branchId: user?.branchId || "owerri",
        shiftId: activeShift?.id || null,
        serviceTier: activeShift?.serviceTier || assignedClient?.serviceTier || "TIER_2",
        tierState: activeShift?.tierState || tierMeta.tierState,
        derivedShiftType: activeShift?.derivedShiftType || tierMeta.derivedShiftType,
        status: "SAVED",
        rnReviewed: false,
      };

      await setDoc(doc(db, "care_logs", logId), payload);
      await setDoc(doc(db, "users", userId, "logs", logId), payload);
      if (activeShift?.id && !activeShift?.isDemoFallback) {
        await setDoc(doc(db, "shifts", activeShift.id, "logs", logId), payload);
      }

      if (outOfRangeFlags.length > 0 || flagConcern) {
        const alertTitle = flagConcern
          ? `Caregiver Concern Flagged: ${clientName}`
          : `Wellness Reading Attention Needed: ${clientName}`;
        const alertMessage = [
          `${payload.caregiverName} saved wellness check for ${clientName} at ${nowWat}.`,
          outOfRangeFlags.length > 0
            ? `Out-of-range: ${outOfRangeFlags.join("; ")}.`
            : "",
          notes.trim() ? `Note: ${notes.trim()}` : "",
        ]
          .filter(Boolean)
          .join(" ");

        await addDoc(collection(db, "notifications"), {
          type: flagConcern ? "CONCERN_FLAG" : "WELLNESS_ALERT",
          severity: outOfRangeFlags.length > 0 ? "HIGH" : "MEDIUM",
          title: alertTitle,
          message: alertMessage,
          text: alertMessage,
          caregiverId: userId,
          clientName,
          branchId: user?.branchId || "owerri",
          read: false,
          resolved: false,
          createdAt: nowIso,
        });
      }

      const timeDisplay = formatWatTime(nowIso, false);
      setLastSavedAt(timeDisplay);
      setFeedback({
        type: "ok",
        text:
          outOfRangeFlags.length > 0 || flagConcern
            ? `Saved at ${timeDisplay}. Alert sent to your RN Supervisor for review.`
            : `Wellness readings saved and timestamped at ${timeDisplay}.`,
      });
      setNotes("");
      setFlagConcern(false);
      if (onSaved) onSaved(payload);
    } catch (err: any) {
      setFeedback({
        type: "err",
        text: err?.message || "Could not save wellness readings.",
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <form
      id="wellness-readings-section"
      onSubmit={handleSaveReadings}
      className="bg-white rounded-2xl border border-[#E6EAF0] p-4 sm:p-6 space-y-6 scroll-mt-24"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#E6EAF0] pb-4">
        <div className="min-w-0">
          <p className="text-xs font-semibold text-[#212E61]">
            Manual Wellness Readings
          </p>
          <h3 className="text-lg sm:text-xl font-bold text-[#263044] mt-0.5 tracking-tight break-words">
            Client Wellness Check: {clientName}
          </h3>
          <p className="text-sm text-[#667085] mt-0.5">
            Enter numeric readings manually. Out-of-range readings notify your RN Supervisor.
          </p>
        </div>
        {lastSavedAt && (
          <div className="text-xs font-semibold text-[#065F46] bg-[#D1FAE5] border border-[#A7F3D0] px-3.5 py-2 rounded-xl inline-flex items-center gap-2 shrink-0 tabular-nums self-start sm:self-center">
            <CheckCircle2 size={15} />
            Last saved {lastSavedAt}
          </div>
        )}
      </div>

      {/* Out of range warning */}
      {outOfRangeFlags.length > 0 && (
        <div className="p-4 rounded-xl bg-[#FEF3C7] border border-[#FDE68A] text-[#92400E] space-y-1">
          <div className="flex items-center gap-2 text-xs font-bold">
            <AlertTriangle size={15} className="shrink-0" />
            <span>Reading Outside Typical Comfort Range</span>
          </div>
          <p className="text-xs sm:text-sm font-medium break-words">
            {outOfRangeFlags.join(" · ")}. Saving will notify your RN Supervisor.
          </p>
        </div>
      )}

      {/* 6 Numeric Manual Input Cards (14px labels, 44 to 48px inputs, aligned unit tags) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {WELLNESS_FIELDS.map((field) => {
          const Icon = field.icon;
          const rawVal = values[field.key];
          const numVal = rawVal.trim() ? Number(rawVal) : null;
          const isAlert =
            numVal !== null &&
            !Number.isNaN(numVal) &&
            (numVal < field.minNormal || numVal > field.maxNormal);

          return (
            <div
              key={field.key}
              className={cn(
                "rounded-xl border p-4 transition-colors space-y-2 min-w-0",
                isAlert
                  ? "border-[#F59E0B] bg-[#FEF3C7]/40"
                  : "border-[#E6EAF0] bg-white"
              )}
            >
              <label
                htmlFor={`wellness-${field.key}`}
                className="text-sm font-semibold text-[#263044] flex items-center gap-2"
              >
                <Icon
                  size={16}
                  className={isAlert ? "text-[#92400E]" : "text-[#212E61]"}
                />
                <span>
                  {field.label} ({field.unit})
                </span>
              </label>

              <div
                className={cn(
                  "h-12 px-3.5 rounded-xl border bg-[#F7F8FA] focus-within:bg-white flex items-center gap-2 transition-colors",
                  isAlert
                    ? "border-[#F59E0B] focus-within:border-[#92400E]"
                    : "border-[#E6EAF0] focus-within:border-[#212E61]"
                )}
              >
                <input
                  id={`wellness-${field.key}`}
                  type="number"
                  inputMode="decimal"
                  step={field.step}
                  value={rawVal}
                  onChange={(e) =>
                    setValues((prev) => ({
                      ...prev,
                      [field.key]: e.target.value,
                    }))
                  }
                  placeholder={field.placeholder}
                  className="w-full min-w-0 bg-transparent text-base font-bold text-[#263044] tabular-nums outline-none placeholder:text-slate-400"
                />
                <span className="text-xs font-semibold text-[#667085] shrink-0 whitespace-nowrap">
                  {field.unit}
                </span>
              </div>

              <p className="text-xs text-[#667085] tabular-nums">
                Typical: {field.minNormal} to {field.maxNormal} {field.unit}
              </p>
            </div>
          );
        })}
      </div>

      {/* Mood, Appetite & Observation Notes */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="p-4 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] space-y-2.5">
          <p className="text-xs font-semibold text-[#667085]">
            Client Mood Today
          </p>
          <div className="flex gap-2">
            {(["Good", "Fair", "Low"] as const).map((opt) => (
              <button
                key={opt}
                type="button"
                onClick={() => setMood(opt)}
                className={cn(
                  "flex-1 min-h-[44px] rounded-xl text-sm font-semibold border transition-colors cursor-pointer",
                  mood === opt
                    ? "bg-[#212E61] text-white border-[#212E61]"
                    : "bg-white text-[#667085] border-[#E6EAF0] hover:text-[#263044]"
                )}
              >
                {opt}
              </button>
            ))}
          </div>
        </div>

        <div className="p-4 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] space-y-2.5">
          <p className="text-xs font-semibold text-[#667085]">Client Appetite</p>
          <div className="flex gap-2">
            {(["Good", "Fair", "Low"] as const).map((opt) => (
              <button
                key={opt}
                type="button"
                onClick={() => setAppetite(opt)}
                className={cn(
                  "flex-1 min-h-[44px] rounded-xl text-sm font-semibold border transition-colors cursor-pointer",
                  appetite === opt
                    ? "bg-[#212E61] text-white border-[#212E61]"
                    : "bg-white text-[#667085] border-[#E6EAF0] hover:text-[#263044]"
                )}
              >
                {opt}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div>
        <label
          htmlFor="care-notes"
          className="block text-sm font-semibold text-[#263044] mb-2"
        >
          Daily Care Observations &amp; Comfort Notes
        </label>
        <textarea
          id="care-notes"
          rows={3}
          maxLength={1000}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Note how the client rested, ate, walked, or any helpful updates for family & RN Supervisor..."
          className="w-full p-3.5 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] focus:bg-white text-sm text-[#263044] outline-none focus:border-[#212E61]"
        />
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <label className="inline-flex items-center gap-2.5 cursor-pointer select-none px-4 min-h-[44px] rounded-xl bg-[#FEF3C7] border border-[#FDE68A] text-xs sm:text-sm font-semibold text-[#92400E]">
          <input
            type="checkbox"
            checked={flagConcern}
            onChange={(e) => setFlagConcern(e.target.checked)}
            className="w-4 h-4 accent-[#92400E]"
          />
          <ShieldAlert size={16} className="shrink-0" />
          <span>Flag Non-Emergency Concern to RN Supervisor</span>
        </label>

        <Button
          type="submit"
          disabled={saving}
          size="lg"
          className="w-full sm:w-auto"
        >
          {saving ? "Saving Readings..." : "Save Readings"}
        </Button>
      </div>

      {feedback && (
        <div
          className={cn(
            "p-3.5 rounded-xl text-sm font-semibold border flex items-center gap-2",
            feedback.type === "ok"
              ? "bg-[#D1FAE5] border-[#A7F3D0] text-[#065F46]"
              : "bg-[#FEE2E2] border-[#FECACA] text-[#991B1B]"
          )}
        >
          {feedback.type === "ok" ? (
            <CheckCircle2 size={16} className="shrink-0" />
          ) : (
            <AlertTriangle size={16} className="shrink-0" />
          )}
          <span className="min-w-0 break-words">{feedback.text}</span>
        </div>
      )}
    </form>
  );
}
