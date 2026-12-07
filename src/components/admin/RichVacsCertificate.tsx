import React, { useState } from "react";
import {
  Award,
  ShieldCheck,
  CheckCircle2,
  Lock,
  Unlock,
  Printer,
  Download,
  ExternalLink,
  QrCode,
  Sparkles,
} from "lucide-react";
import {
  CaregiverCertificateRecord,
  VACS_CERTIFICATE_RANKS,
} from "../../lib/certificateEngine";

interface RichVacsCertificateProps {
  certificate: CaregiverCertificateRecord;
  showWorkflowStamps?: boolean;
  onClose?: () => void;
  allowTemplateToggle?: boolean;
}

export const RichVacsCertificate: React.FC<RichVacsCertificateProps> = ({
  certificate,
  showWorkflowStamps = true,
  onClose,
  allowTemplateToggle = true,
}) => {
  // Option to view either the Ornate Vector Master or the Photographic Master Template Overlay
  const [viewMode, setViewMode] = useState<"ORNATE_VECTOR" | "TEMPLATE_OVERLAY">(
    certificate.rank === "SCA_I" ? "TEMPLATE_OVERLAY" : "ORNATE_VECTOR"
  );

  const rankSpec = VACS_CERTIFICATE_RANKS[certificate.rank] || VACS_CERTIFICATE_RANKS.HCA;

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="space-y-4">
      {/* Top Controls Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-[#18234C] text-white p-4 rounded-2xl border border-[#CEA663]/40 shadow-md print:hidden">
        <div className="flex items-center gap-2.5">
          <div className="w-10 h-10 rounded-xl bg-[#CEA663] text-[#18234C] flex items-center justify-center font-bold shadow">
            <Award className="w-5 h-5" />
          </div>
          <div>
            <div className="text-xs font-bold uppercase tracking-wider text-[#CEA663]">
              Official VACS Master Credential
            </div>
            <div className="text-sm font-bold text-white flex items-center gap-2">
              <span>{certificate.staffName}</span>
              <span className="text-xs px-2 py-0.5 rounded bg-[#CEA663]/20 text-[#CEA663] font-mono">
                {certificate.id}
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {allowTemplateToggle && (
            <div className="flex items-center bg-black/30 p-1 rounded-xl border border-white/10 text-xs">
              <button
                type="button"
                onClick={() => setViewMode("TEMPLATE_OVERLAY")}
                className={`px-3 py-1.5 rounded-lg font-bold transition ${
                  viewMode === "TEMPLATE_OVERLAY"
                    ? "bg-[#CEA663] text-[#18234C] shadow"
                    : "text-slate-300 hover:text-white"
                }`}
              >
                High-Resolution Master Template
              </button>
              <button
                type="button"
                onClick={() => setViewMode("ORNATE_VECTOR")}
                className={`px-3 py-1.5 rounded-lg font-bold transition ${
                  viewMode === "ORNATE_VECTOR"
                    ? "bg-[#CEA663] text-[#18234C] shadow"
                    : "text-slate-300 hover:text-white"
                }`}
              >
                Ornate Vector Master
              </button>
            </div>
          )}

          {certificate.canDownload ? (
            <button
              onClick={handlePrint}
              className="px-4 py-2 bg-gradient-to-r from-[#CEA663] to-[#ECC876] hover:from-[#c29b56] hover:to-[#dbb562] text-[#18234C] font-extrabold rounded-xl text-xs flex items-center gap-2 shadow transition"
            >
              <Printer className="w-4 h-4" /> Download / Print PDF
            </button>
          ) : (
            <div className="px-3 py-1.5 bg-amber-500/20 border border-amber-400/40 text-amber-200 text-xs font-bold rounded-xl flex items-center gap-1.5">
              <Lock className="w-3.5 h-3.5" /> Download Locked: Awaiting Super Admin Final Approval
            </div>
          )}

          {onClose && (
            <button
              onClick={onClose}
              className="px-3 py-2 bg-white/10 hover:bg-white/20 text-white rounded-xl text-xs font-semibold transition"
            >
              Close
            </button>
          )}
        </div>
      </div>

      {/* Main Certificate Render Canvas */}
      {viewMode === "TEMPLATE_OVERLAY" ? (
        /* High-Resolution Photographic Master Template with Calibrated Overlays */
        <div className="relative w-full max-w-5xl mx-auto rounded-2xl overflow-hidden shadow-2xl border-4 border-[#CEA663] bg-[#0A122C]">
          <div className="relative aspect-[3/2] w-full select-none">
            {/* Master Template Background Asset */}
            <img
              src="/assets/aistudio/VACS_Senior_Care_Assistant_Certificate_05f3d93f.png"
              alt="Visiting Angels Caregivers Solutions Master Certificate"
              className="w-full h-full object-cover pointer-events-none"
            />

            {/* Dynamic Recipient Name Overlay */}
            <div
              className="absolute left-0 right-0 text-center pointer-events-none"
              style={{ top: "45.5%" }}
            >
              <span
                className="font-serif font-black tracking-wide text-[#101C46] drop-shadow-sm px-6 py-0.5 inline-block text-lg sm:text-2xl md:text-3xl lg:text-4xl"
                style={{
                  fontFamily: "Georgia, serif",
                  textShadow: "0 1px 1px rgba(255,255,255,0.8)",
                }}
              >
                {certificate.staffName}
              </span>
            </div>

            {/* Dynamic Rank Plaque Text (if different from default SCA I) */}
            {certificate.rank !== "SCA_I" && (
              <>
                <div
                  className="absolute left-[20%] right-[20%] text-center pointer-events-none"
                  style={{ top: "24.5%" }}
                >
                  <span className="font-serif font-black text-amber-300 text-xs sm:text-lg md:text-xl lg:text-2xl tracking-wider uppercase drop-shadow">
                    ★ {certificate.rankFullName} ({certificate.rank}) ★
                  </span>
                </div>
                <div
                  className="absolute left-[20%] right-[20%] text-center pointer-events-none"
                  style={{ top: "54.8%" }}
                >
                  <span className="font-serif font-bold text-amber-200 text-xs sm:text-sm md:text-base lg:text-lg tracking-wide uppercase drop-shadow">
                    {certificate.rankFullName} ({certificate.rank})
                  </span>
                </div>
              </>
            )}

            {/* Certificate Number Pill Overlay */}
            <div
              className="absolute pointer-events-none flex items-center justify-center font-mono font-bold text-[#18234C] text-[10px] sm:text-xs md:text-sm lg:text-base"
              style={{
                top: "79.2%",
                left: "26.2%",
                width: "16.8%",
                height: "4.2%",
              }}
            >
              <span className="truncate">{certificate.id}</span>
            </div>

            {/* Issue Date Pill Overlay */}
            <div
              className="absolute pointer-events-none flex items-center justify-center font-mono font-bold text-[#18234C] text-[10px] sm:text-xs md:text-sm lg:text-base"
              style={{
                top: "79.2%",
                left: "74.8%",
                width: "16.8%",
                height: "4.2%",
              }}
            >
              <span>{certificate.issueDate}</span>
            </div>

            {/* Supervising Registered Nurse Signature Overlay */}
            <div
              className="absolute pointer-events-none flex flex-col items-center justify-end text-center"
              style={{
                top: "84.5%",
                left: "8%",
                width: "30%",
                height: "6%",
              }}
            >
              <span
                className="font-serif italic font-bold text-[#18234C] text-xs sm:text-sm md:text-base tracking-wide"
                style={{ fontFamily: "'Brush Script MT', cursive, serif" }}
              >
                {certificate.rnApproved ? certificate.rnApprovedBy : "Pending RN Review"}
              </span>
              {certificate.rnApprovedAtWAT && (
                <span className="text-[8px] sm:text-[9px] text-slate-600 font-mono">
                  WAT: {certificate.rnApprovedAtWAT}
                </span>
              )}
            </div>

            {/* Authorized VACS Representative Signature Overlay */}
            <div
              className="absolute pointer-events-none flex flex-col items-center justify-end text-center"
              style={{
                top: "84.5%",
                left: "62%",
                width: "30%",
                height: "6%",
              }}
            >
              <span
                className="font-serif italic font-bold text-[#18234C] text-xs sm:text-sm md:text-base tracking-wide"
                style={{ fontFamily: "'Brush Script MT', cursive, serif" }}
              >
                {certificate.coordinatorOrAdminApproved
                  ? certificate.approvedByName
                  : "Pending Coordinator Review"}
              </span>
              {certificate.approvedAtWAT && (
                <span className="text-[8px] sm:text-[9px] text-slate-600 font-mono">
                  WAT: {certificate.approvedAtWAT}
                </span>
              )}
            </div>
          </div>
        </div>
      ) : (
        /* Ornate Pure-Vector Master Certificate (Reproducing Master Aesthetics for all ranks) */
        <div className="relative w-full max-w-5xl mx-auto bg-gradient-to-br from-[#121E42] via-[#1E2E62] to-[#0D1636] p-4 sm:p-8 md:p-12 rounded-3xl shadow-2xl border-4 border-[#CEA663] text-white overflow-hidden">
          {/* Ornate Gold Outer Filigree Frame Accents */}
          <div className="absolute top-2 left-2 w-16 h-16 border-t-4 border-l-4 border-[#CEA663] rounded-tl-2xl pointer-events-none" />
          <div className="absolute top-2 right-2 w-16 h-16 border-t-4 border-r-4 border-[#CEA663] rounded-tr-2xl pointer-events-none" />
          <div className="absolute bottom-2 left-2 w-16 h-16 border-b-4 border-l-4 border-[#CEA663] rounded-bl-2xl pointer-events-none" />
          <div className="absolute bottom-2 right-2 w-16 h-16 border-b-4 border-r-4 border-[#CEA663] rounded-br-2xl pointer-events-none" />

          {/* Inner Golden Border Card */}
          <div className="bg-[#FAF8F5] text-[#18234C] rounded-2xl p-6 sm:p-10 md:p-12 border-2 border-[#CEA663] shadow-inner relative overflow-hidden">
            {/* Watermark Feather / House Emblem */}
            <div className="absolute inset-0 flex items-center justify-center opacity-5 pointer-events-none">
              <Award className="w-[500px] h-[500px] text-[#18234C]" />
            </div>

            {/* Header: Logo, Laurel Medallion, Motto */}
            <div className="flex flex-col sm:flex-row items-center justify-between gap-4 border-b-2 border-[#CEA663]/40 pb-6 relative z-10">
              {/* VACS Brand Logo */}
              <div className="flex items-center gap-3">
                <div className="w-14 h-14 rounded-2xl bg-[#18234C] text-[#CEA663] flex items-center justify-center shadow-md font-serif font-black text-2xl border-2 border-[#CEA663]">
                  V
                </div>
                <div>
                  <div className="text-2xl font-serif font-black text-[#18234C] tracking-tight">
                    VACS
                  </div>
                  <div className="text-sm font-bold text-[#18234C] leading-none">
                    Visiting Angels
                  </div>
                  <div className="text-xs text-[#86602B] font-semibold">
                    Caregivers Solutions
                  </div>
                  <div className="text-[10px] text-slate-500 italic">
                    Compassionate Care. A Better Tomorrow.
                  </div>
                </div>
              </div>

              {/* Center Laurel Wreath Medallion */}
              <div className="w-20 h-20 rounded-full bg-gradient-to-br from-[#ECC876] via-[#CEA663] to-[#86602B] p-1 shadow-lg flex items-center justify-center">
                <div className="w-full h-full rounded-full bg-[#18234C] flex flex-col items-center justify-center text-[#CEA663] border border-[#FBF1D5]">
                  <ShieldCheck className="w-8 h-8" />
                  <span className="text-[8px] font-bold tracking-widest uppercase text-amber-200">
                    VACS
                  </span>
                </div>
              </div>

              {/* Right Motto */}
              <div className="text-center sm:text-right">
                <div className="font-serif italic font-bold text-sm text-[#86602B] tracking-wider">
                  Care · Support · Dignity
                </div>
                <div className="text-[11px] text-slate-500 font-medium mt-1">
                  Accredited Home Care Framework
                </div>
              </div>
            </div>

            {/* Title Section: Hexagonal Navy Plaque with Gold Bevel */}
            <div className="my-8 text-center relative z-10">
              <div className="inline-block bg-[#18234C] text-amber-300 px-8 py-3 rounded-2xl border-2 border-[#CEA663] shadow-lg max-w-2xl w-full">
                <div className="text-base sm:text-2xl md:text-3xl font-serif font-black tracking-wider uppercase drop-shadow">
                  ★ {certificate.rankFullName} ★
                </div>
                <div className="text-xs sm:text-sm font-bold text-amber-200 tracking-widest mt-0.5">
                  ({certificate.rank})
                </div>
              </div>

              {/* 3D Gold Ribbon Banner */}
              <div className="mt-2 inline-block bg-gradient-to-r from-[#86602B] via-[#CEA663] to-[#86602B] text-[#18234C] font-black text-xs sm:text-sm px-6 py-1.5 rounded-full shadow border border-[#FBF1D5] tracking-widest uppercase">
                ★ VACS CERTIFICATE ★
              </div>
            </div>

            {/* Recipient Details */}
            <div className="text-center space-y-4 my-8 relative z-10">
              <p className="font-serif italic text-base sm:text-lg text-[#18234C]">
                This is to certify that
              </p>

              <div className="inline-block border-b-2 border-[#CEA663] pb-2 px-8 min-w-[280px]">
                <span
                  className="font-serif font-extrabold text-2xl sm:text-3xl md:text-4xl text-[#18234C] tracking-wide"
                  style={{ fontFamily: "Georgia, serif" }}
                >
                  {certificate.staffName}
                </span>
              </div>

              <div className="text-xs font-mono font-bold text-slate-500">
                Staff ID: {certificate.staffId}
              </div>

              <p className="text-xs sm:text-sm font-medium text-slate-600 max-w-xl mx-auto">
                has successfully met the requirements and is hereby recognized as a
              </p>

              {/* Mid Navy Plaque */}
              <div className="inline-block bg-[#18234C] text-amber-200 px-6 py-2 rounded-xl border border-[#CEA663] shadow text-xs sm:text-sm md:text-base font-serif font-bold uppercase tracking-wider">
                {certificate.rankFullName} ({certificate.rank})
              </div>

              {/* Attestation Text Box */}
              <div className="max-w-2xl mx-auto bg-white/90 p-4 sm:p-5 rounded-xl border border-[#CEA663]/40 shadow-sm text-center">
                <p className="text-xs sm:text-sm text-slate-700 italic leading-relaxed">
                  "{certificate.attestationText}"
                </p>
              </div>

              {/* Restriction Gold Banner */}
              <div className="inline-block bg-gradient-to-r from-[#ECC876] via-[#CEA663] to-[#ECC876] text-[#18234C] font-bold text-xs sm:text-sm px-6 py-1.5 rounded-lg border border-[#86602B] shadow">
                {certificate.restrictionText}
              </div>
            </div>

            {/* Metadata Pills: Certificate Number & Issue Date */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 max-w-2xl mx-auto my-8 relative z-10">
              <div className="bg-white p-3 rounded-full border-2 border-[#CEA663] flex items-center justify-between px-5 shadow-sm">
                <span className="text-xs font-bold text-slate-500 uppercase">
                  Certificate Number:
                </span>
                <span className="font-mono font-bold text-xs sm:text-sm text-[#18234C]">
                  {certificate.id}
                </span>
              </div>
              <div className="bg-white p-3 rounded-full border-2 border-[#CEA663] flex items-center justify-between px-5 shadow-sm">
                <span className="text-xs font-bold text-slate-500 uppercase">
                  Issue Date:
                </span>
                <span className="font-mono font-bold text-xs sm:text-sm text-[#18234C]">
                  {certificate.issueDate}
                </span>
              </div>
            </div>

            {/* Signatures & Seal Block */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 items-end pt-8 border-t-2 border-[#CEA663]/40 relative z-10">
              {/* Left: RN Supervisor */}
              <div className="text-center sm:text-left space-y-1">
                <div className="font-serif italic font-bold text-base text-[#18234C] border-b border-slate-400 pb-1 inline-block min-w-[180px]">
                  {certificate.rnApproved ? certificate.rnApprovedBy : "Pending RN Sign-Off"}
                </div>
                <div className="text-xs font-bold text-[#18234C]">
                  Supervising Registered Nurse (RN)
                </div>
                {certificate.rnApprovedAtWAT && (
                  <div className="text-[10px] text-slate-500 font-mono">
                    Signed: {certificate.rnApprovedAtWAT}
                  </div>
                )}
              </div>

              {/* Center: Gold Medallion Seal */}
              <div className="flex flex-col items-center justify-center">
                <div className="w-16 h-16 rounded-full bg-gradient-to-br from-[#ECC876] via-[#CEA663] to-[#86602B] p-0.5 shadow-xl flex items-center justify-center border-2 border-dashed border-[#18234C]">
                  <div className="w-full h-full rounded-full bg-[#18234C] flex flex-col items-center justify-center text-amber-300 text-[10px] font-black tracking-widest uppercase">
                    <span>★ VACS ★</span>
                    <span className="text-[8px] text-amber-200">SEAL</span>
                  </div>
                </div>
                <div className="text-[9px] font-bold text-slate-500 uppercase tracking-widest mt-1">
                  Official Verification Seal
                </div>
              </div>

              {/* Right: Authorized Representative */}
              <div className="text-center sm:text-right space-y-1">
                <div className="font-serif italic font-bold text-base text-[#18234C] border-b border-slate-400 pb-1 inline-block min-w-[180px]">
                  {certificate.coordinatorOrAdminApproved
                    ? certificate.approvedByName
                    : "Pending Coordinator Sign-Off"}
                </div>
                <div className="text-xs font-bold text-[#18234C]">
                  Authorized VACS Management Representative
                </div>
                {certificate.approvedAtWAT && (
                  <div className="text-[10px] text-slate-500 font-mono">
                    Signed: {certificate.approvedAtWAT}
                  </div>
                )}
              </div>
            </div>

            {/* Bottom Motto Ribbon */}
            <div className="mt-8 text-center relative z-10">
              <div className="inline-block bg-[#18234C] text-[#CEA663] font-serif italic font-bold text-xs sm:text-sm px-8 py-2 rounded-full border border-[#CEA663] shadow">
                Caring Today. Empowering Tomorrow.
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Workflow Approvals Status Summary (Print-Hidden) */}
      {showWorkflowStamps && (
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm print:hidden">
          <div className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-3 flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-[#CEA663]" />
            Official Field Clearance &amp; Issuance Lifecycle
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
            <div
              className={`p-3.5 rounded-xl border ${
                certificate.academyCompleted
                  ? "bg-emerald-50 border-emerald-200 text-emerald-900"
                  : "bg-slate-50 border-slate-200 text-slate-600"
              }`}
            >
              <div className="font-bold flex items-center justify-between">
                <span>Step 1: Academy Courses</span>
                {certificate.academyCompleted ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                ) : (
                  <span className="text-[10px] text-slate-500">Pending</span>
                )}
              </div>
              <div className="text-[11px] mt-1">
                {certificate.academyCompleted
                  ? `Completed: ${certificate.academyCompletedAtWAT || "Verified"}`
                  : "All modules must be passed"}
              </div>
            </div>

            <div
              className={`p-3.5 rounded-xl border ${
                certificate.fieldCleared
                  ? "bg-emerald-50 border-emerald-200 text-emerald-900"
                  : "bg-amber-50 border-amber-200 text-amber-900"
              }`}
            >
              <div className="font-bold flex items-center justify-between">
                <span>Step 2: Dual Field Clearance</span>
                {certificate.fieldCleared ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                ) : (
                  <span className="text-[10px] text-amber-700">In Progress</span>
                )}
              </div>
              <div className="text-[11px] mt-1 space-y-0.5">
                <div>RN: {certificate.rnApproved ? "Approved" : "Awaiting RN Sign"}</div>
                <div>
                  Coord/Admin:{" "}
                  {certificate.coordinatorOrAdminApproved
                    ? "Approved"
                    : "Awaiting Coord Sign"}
                </div>
              </div>
            </div>

            <div
              className={`p-3.5 rounded-xl border ${
                certificate.superAdminApproved
                  ? "bg-blue-50 border-blue-200 text-blue-900"
                  : "bg-amber-50 border-amber-200 text-amber-900"
              }`}
            >
              <div className="font-bold flex items-center justify-between">
                <span>Step 3: Super Admin Release</span>
                {certificate.superAdminApproved ? (
                  <Unlock className="w-4 h-4 text-blue-600" />
                ) : (
                  <Lock className="w-4 h-4 text-amber-700" />
                )}
              </div>
              <div className="text-[11px] mt-1">
                {certificate.superAdminApproved
                  ? `Download Unlocked: ${certificate.superAdminApprovedBy}`
                  : "Locked: Awaiting Super Admin Final Approval to Download"}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
