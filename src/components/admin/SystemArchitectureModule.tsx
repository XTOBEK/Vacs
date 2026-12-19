import React from "react";
import { ShieldCheck, Award, FileText, Lock } from "lucide-react";
import { CANONICAL_VACS_ARCHITECTURE } from "../../lib/systemArchitecture";

export const SystemArchitectureModule: React.FC = () => {
  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-6 shadow-sm font-sans">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 pb-5">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#CEA663]/15 text-[#86602B] text-xs font-bold border border-[#CEA663]/30">
            <ShieldCheck size={14} /> VACS Multi-Tenant System Architecture
          </div>
          <h2 className="text-xl font-extrabold text-[#212E61] tracking-tight">
            System Architecture &amp; Governance Specification
          </h2>
          <p className="text-xs text-slate-500">
            Saved system design governing Visiting Angels Caregivers Solutions (VACS) domain boundaries, role isolation, and security modules.
          </p>
        </div>
        <div className="text-right shrink-0">
          <div className="text-xs font-mono font-bold text-[#0F4C5C]">
            {CANONICAL_VACS_ARCHITECTURE.appName}
          </div>
          <div className="text-[10px] text-slate-400 font-mono">
            {CANONICAL_VACS_ARCHITECTURE.domain}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="bg-[#F8FAFC] rounded-xl p-5 border border-slate-200 space-y-3">
          <h3 className="text-sm font-bold text-[#212E61] flex items-center gap-2">
            <Lock size={16} className="text-[#CEA663]" /> Core Architectural Rules
          </h3>
          <ul className="space-y-2 text-xs text-slate-600 leading-relaxed">
            {CANONICAL_VACS_ARCHITECTURE.coreRules.map((rule, idx) => (
              <li key={idx} className="flex items-start gap-2">
                <span className="text-[#CEA663] font-bold">&bull;</span>
                <span>{rule}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="bg-[#F8FAFC] rounded-xl p-5 border border-slate-200 space-y-3">
          <h3 className="text-sm font-bold text-[#212E61] flex items-center gap-2">
            <Award size={16} className="text-[#0F4C5C]" /> 5 Mapped Enterprise Modules
          </h3>
          <div className="space-y-2 text-xs text-slate-600">
            {CANONICAL_VACS_ARCHITECTURE.modules.map((m) => (
              <div key={m.name} className="p-2.5 bg-white rounded-lg border border-slate-100">
                <strong className="text-[#212E61]">{m.name} ({m.mappedSystem}):</strong>{" "}
                <span className="text-slate-500">{m.description}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="bg-[#18234C] text-white rounded-xl p-5 space-y-3">
        <h3 className="text-sm font-bold text-amber-200 flex items-center gap-2">
          <FileText size={16} className="text-[#CEA663]" /> Functional Rules &amp; Shift Compliance
        </h3>
        <ul className="space-y-1.5 text-xs text-slate-200 leading-relaxed">
          {CANONICAL_VACS_ARCHITECTURE.functionalRules.map((fr, idx) => (
            <li key={idx} className="flex items-start gap-2">
              <span className="text-[#CEA663] font-bold">✓</span>
              <span>{fr}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
};

export default SystemArchitectureModule;
