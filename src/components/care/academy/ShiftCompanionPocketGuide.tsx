import React from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Eye,
  MapPin,
  PhoneCall,
  Printer,
  ShieldAlert,
} from "lucide-react";
import {
  ADULT_VITAL_RANGES,
  UNIVERSAL_BEGINNING_STEPS,
  UNIVERSAL_ENDING_STEPS,
  VACS_ACADEMY_CONTACT,
} from "../../../lib/vacsAcademyData";
import { Button } from "../../ui/Button";

export default function ShiftCompanionPocketGuide() {
  return (
    <div className="space-y-6">
      {/* Emergency Action Header */}
      <div className="bg-[#212E61] text-white rounded-2xl p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <p className="text-xs font-bold uppercase tracking-wider text-[#CEA663]">
            VACS Shift Companion · Quick-Reference Field Card
          </p>
          <h3 className="text-xl sm:text-2xl font-bold tracking-tight">
            Owerri Home Care Emergency &amp; Bedside Pocket Guide
          </h3>
          <p className="text-xs text-white/80 flex items-center gap-1.5">
            <MapPin size={13} className="text-[#CEA663] shrink-0" />
            <span>{VACS_ACADEMY_CONTACT.hq}</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <a
            href={VACS_ACADEMY_CONTACT.dispatchTel}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#CEA663] text-[#212E61] font-extrabold text-xs hover:opacity-95 transition"
          >
            <PhoneCall size={15} />
            Call RN Dispatch ({VACS_ACADEMY_CONTACT.dispatchPhone})
          </a>
          <a
            href="tel:112"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-rose-600 text-white font-bold text-xs hover:bg-rose-700 transition"
          >
            <ShieldAlert size={15} />
            Emergency 112
          </a>
          <Button
            type="button"
            variant="outline"
            onClick={() => window.print()}
            className="h-10 px-4 rounded-xl text-xs font-bold bg-white/10 text-white border-white/25 hover:bg-white/20 gap-1.5"
          >
            <Printer size={14} /> Print Card
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Critical Red Flag Vitals */}
        <div className="lg:col-span-7 bg-white border border-[#E6EAF0] rounded-2xl p-5 space-y-3">
          <div className="flex items-center gap-2">
            <AlertTriangle size={18} className="text-rose-700" />
            <h4 className="text-base font-bold text-[#212E61]">
              Critical Vital Red Flags (Escalate Immediately)
            </h4>
          </div>
          <div className="divide-y divide-[#E6EAF0] text-xs sm:text-sm">
            {ADULT_VITAL_RANGES.map((row) => (
              <div key={row.parameter} className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                <div>
                  <p className="font-bold text-[#263044]">{row.parameter}</p>
                  <p className="text-xs text-emerald-800 font-mono tabular-nums">
                    Normal: {row.normal}
                  </p>
                </div>
                <p className="text-xs font-mono font-bold text-rose-800 bg-rose-50 px-2.5 py-1 rounded-lg border border-rose-200 tabular-nums">
                  {row.critical}
                </p>
              </div>
            ))}
          </div>
        </div>

        {/* SBAR Call Script & Darker Skin Check */}
        <div className="lg:col-span-5 space-y-5">
          <div className="bg-white border border-[#E6EAF0] rounded-2xl p-5 space-y-2.5">
            <h4 className="text-base font-bold text-[#212E61]">4-Line SBAR RN Call Script</h4>
            <ol className="space-y-2 text-xs sm:text-sm text-[#263044] list-decimal pl-4">
              <li>
                <strong>Situation:</strong> State client name, zone, and the single worst abnormal vital or red flag immediately.
              </li>
              <li>
                <strong>Background:</strong> Share care history, mobility notes, or medication reminder context.
              </li>
              <li>
                <strong>Assessment:</strong> Read full numbers (BP, HR, RR, SpO2, Temp) and airway/skin signs.
              </li>
              <li>
                <strong>Recommendation:</strong> Confirm upright/safe position and ask RN for 112 or next action.
              </li>
            </ol>
          </div>

          <div className="bg-[#EEF6F6] border border-[#A3C7CF] rounded-2xl p-5 space-y-2">
            <div className="flex items-center gap-2 text-[#212E61] font-bold text-sm">
              <Eye size={16} />
              <span>Darker-Skin Cyanosis Visual Check</span>
            </div>
            <p className="text-xs text-[#263044] leading-relaxed">
              Always check inner lower eyelids (conjunctiva), tongue, oral mucous membranes, and nailbeds for an ashen, dusky gray, or pale color instead of relying on skin blushing.
            </p>
          </div>
        </div>
      </div>

      {/* 60-Second Beginning & Ending Checklist */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <div className="bg-white border border-[#E6EAF0] rounded-2xl p-5 space-y-2.5">
          <h4 className="text-sm font-bold uppercase tracking-wider text-[#212E61]">
            Beginning Steps (Every Visit)
          </h4>
          <ul className="space-y-1.5 text-xs text-[#263044]">
            {UNIVERSAL_BEGINNING_STEPS.map((st) => (
              <li key={st.id} className="flex items-center gap-2">
                <CheckCircle2 size={14} className="text-emerald-600 shrink-0" />
                <span>
                  <strong>{st.order}. {st.label}:</strong> {st.detail}
                </span>
              </li>
            ))}
          </ul>
        </div>

        <div className="bg-white border border-[#E6EAF0] rounded-2xl p-5 space-y-2.5">
          <h4 className="text-sm font-bold uppercase tracking-wider text-[#212E61]">
            Ending Steps (Every Visit)
          </h4>
          <ul className="space-y-1.5 text-xs text-[#263044]">
            {UNIVERSAL_ENDING_STEPS.map((st) => (
              <li key={st.id} className="flex items-center gap-2">
                <CheckCircle2 size={14} className="text-emerald-600 shrink-0" />
                <span>
                  <strong>{st.order}. {st.label}:</strong> {st.detail}
                </span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
