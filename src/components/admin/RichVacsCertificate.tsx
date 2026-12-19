import React, { useLayoutEffect, useRef, useState } from "react";
import {
  Award,
  ShieldCheck,
  CheckCircle2,
  Lock,
  Unlock,
  Printer,
  Maximize2,
} from "lucide-react";
import {
  CaregiverCertificateRecord,
} from "../../lib/certificateEngine";

interface RichVacsCertificateProps {
  certificate: CaregiverCertificateRecord;
  showWorkflowStamps?: boolean;
  onClose?: () => void;
  allowTemplateToggle?: boolean;
  zoomMultiplier?: number;
  compactToolbar?: boolean;
}

const LANDSCAPE_W = 1056;
const LANDSCAPE_H = 746; // Exact 297:210 A4 Landscape proportion
const PHOTO_W = 1056;
const PHOTO_H = 704; // Exact 3:2 Landscape proportion

export const RichVacsCertificate: React.FC<RichVacsCertificateProps> = ({
  certificate,
  showWorkflowStamps = true,
  onClose,
  allowTemplateToggle = true,
  zoomMultiplier = 1,
  compactToolbar = false,
}) => {
  const [viewMode, setViewMode] = useState<"A4_LANDSCAPE" | "TEMPLATE_OVERLAY">(
    "A4_LANDSCAPE"
  );
  const stageRef = useRef<HTMLDivElement | null>(null);
  const [containerWidth, setContainerWidth] = useState<number>(() =>
    typeof window !== "undefined" ? Math.max(260, window.innerWidth - 48) : LANDSCAPE_W
  );

  useLayoutEffect(() => {
    const el = stageRef.current;
    if (!el) return;

    const updateWidth = () => {
      const next = el.clientWidth;
      if (next > 0) {
        setContainerWidth(next);
      }
    };

    updateWidth();

    if (typeof ResizeObserver !== "undefined") {
      const observer = new ResizeObserver(() => updateWidth());
      observer.observe(el);
      return () => observer.disconnect();
    }

    window.addEventListener("resize", updateWidth);
    return () => window.removeEventListener("resize", updateWidth);
  }, []);

  const baseW = viewMode === "TEMPLATE_OVERLAY" ? PHOTO_W : LANDSCAPE_W;
  const baseH = viewMode === "TEMPLATE_OVERLAY" ? PHOTO_H : LANDSCAPE_H;

  const fitScale = containerWidth > 0 ? Math.min(1, containerWidth / baseW) : 1;
  const activeScale = Math.max(0.2, fitScale * zoomMultiplier);
  const scaledW = Math.round(baseW * activeScale);
  const scaledH = Math.round(baseH * activeScale);
  const fitPercent = Math.round(activeScale * 100);

  const isRevoked = certificate.status === "REVOKED";
  const isDownloadReleased = Boolean(
    !isRevoked && certificate.canDownload && certificate.superAdminApproved
  );

  const handlePrint = () => {
    if (!isDownloadReleased) return;
    window.print();
  };

  return (
    <div className="space-y-4 font-sans w-full min-w-0">
      {/* Top Controls Toolbar - Print Hidden */}
      {compactToolbar ? (
        allowTemplateToggle && (
          <div className="flex flex-wrap items-center justify-between gap-2 bg-[#121A38] text-white px-3 py-2 rounded-xl border border-[#CEA663]/30 print:hidden">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-amber-200">
              <Maximize2 className="w-3.5 h-3.5 text-[#CEA663] shrink-0" />
              <span>A4 Landscape ({fitPercent}% scale)</span>
            </div>
            <div className="flex items-center bg-black/30 p-1 rounded-lg border border-white/10 text-[11px]">
              <button
                type="button"
                onClick={() => setViewMode("A4_LANDSCAPE")}
                className={`px-2.5 py-1 rounded-md font-bold transition cursor-pointer ${
                  viewMode === "A4_LANDSCAPE"
                    ? "bg-[#CEA663] text-[#18234C] shadow"
                    : "text-slate-300 hover:text-white"
                }`}
              >
                A4 Landscape Master
              </button>
              <button
                type="button"
                onClick={() => setViewMode("TEMPLATE_OVERLAY")}
                className={`px-2.5 py-1 rounded-md font-bold transition cursor-pointer ${
                  viewMode === "TEMPLATE_OVERLAY"
                    ? "bg-[#CEA663] text-[#18234C] shadow"
                    : "text-slate-300 hover:text-white"
                }`}
              >
                Photographic Master
              </button>
            </div>
          </div>
        )
      ) : (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[#18234C] text-white p-3.5 sm:p-4 rounded-2xl border border-[#CEA663]/40 shadow-md print:hidden">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[#CEA663] text-[#18234C] flex items-center justify-center font-bold shadow shrink-0">
              <Award className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#CEA663] truncate">
                Official VACS A4 Landscape Credential
              </div>
              <div className="text-sm font-bold text-white flex items-center gap-2 flex-wrap">
                <span className="truncate">{certificate.staffName}</span>
                <span className="text-[11px] px-2 py-0.5 rounded bg-[#CEA663]/20 text-[#CEA663] font-mono shrink-0">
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
                  onClick={() => setViewMode("A4_LANDSCAPE")}
                  className={`px-2.5 sm:px-3 py-1.5 rounded-lg font-bold transition cursor-pointer ${
                    viewMode === "A4_LANDSCAPE"
                      ? "bg-[#CEA663] text-[#18234C] shadow"
                      : "text-slate-300 hover:text-white"
                  }`}
                >
                  A4 Landscape
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode("TEMPLATE_OVERLAY")}
                  className={`px-2.5 sm:px-3 py-1.5 rounded-lg font-bold transition cursor-pointer ${
                    viewMode === "TEMPLATE_OVERLAY"
                      ? "bg-[#CEA663] text-[#18234C] shadow"
                      : "text-slate-300 hover:text-white"
                  }`}
                >
                  Photographic
                </button>
              </div>
            )}

            {isRevoked ? (
              <div className="px-3 py-1.5 bg-rose-500/20 border border-rose-400/40 text-rose-200 text-xs font-bold rounded-xl flex items-center gap-1.5">
                <Lock className="w-3.5 h-3.5 shrink-0" /> Revoked Certificate
              </div>
            ) : isDownloadReleased ? (
              <button
                type="button"
                onClick={handlePrint}
                className="px-3.5 sm:px-4 py-2 bg-gradient-to-r from-[#CEA663] to-[#ECC876] hover:from-[#c29b56] hover:to-[#dbb562] text-[#18234C] font-extrabold rounded-xl text-xs flex items-center gap-2 shadow transition cursor-pointer"
              >
                <Printer className="w-4 h-4 shrink-0" /> Download / Print PDF
              </button>
            ) : (
              <div className="px-3 py-1.5 bg-amber-500/20 border border-amber-400/40 text-amber-200 text-xs font-bold rounded-xl flex items-center gap-1.5">
                <Lock className="w-3.5 h-3.5 shrink-0" /> Download Locked: Needs Field &amp; Management Approval
              </div>
            )}

            {onClose && (
              <button
                type="button"
                onClick={onClose}
                className="px-3 py-2 bg-white/10 hover:bg-white/20 text-white rounded-xl text-xs font-semibold transition cursor-pointer"
              >
                Close
              </button>
            )}
          </div>
        </div>
      )}

      {/* Print isolation styles for exact A4 Landscape single-page output */}
      <style>{`
        @media print {
          @page {
            size: A4 landscape;
            margin: 0;
          }
          body * {
            visibility: hidden !important;
          }
          .vacs-cert-stage,
          .vacs-cert-flow-box {
            width: auto !important;
            height: auto !important;
            overflow: visible !important;
            margin: 0 !important;
            padding: 0 !important;
          }
          #printable-certificate-card,
          #printable-certificate-card * {
            visibility: visible !important;
          }
          #printable-certificate-card {
            position: fixed !important;
            left: 0 !important;
            top: 0 !important;
            width: 297mm !important;
            height: 210mm !important;
            max-width: none !important;
            max-height: none !important;
            transform: none !important;
            margin: 0 !important;
            box-shadow: none !important;
            border-radius: 0 !important;
            z-index: 99999 !important;
            print-color-adjust: exact !important;
            -webkit-print-color-adjust: exact !important;
            page-break-after: avoid;
            page-break-inside: avoid;
          }
        }
      `}</style>

      {/* Responsive Auto-Fitted Landscape Stage (Always strictly landscape & completely in view on mobile) */}
      <div
        ref={stageRef}
        className="vacs-cert-stage w-full min-w-0 overflow-x-auto pb-1"
      >
        <div
          className="vacs-cert-flow-box mx-auto relative transition-all duration-150"
          style={{ width: `${scaledW}px`, height: `${scaledH}px` }}
        >
          {viewMode === "TEMPLATE_OVERLAY" ? (
            <div
              id="printable-certificate-card"
              className="relative rounded-2xl overflow-hidden shadow-2xl border-4 border-[#CEA663] bg-[#0A122C] select-none"
              style={{
                width: `${PHOTO_W}px`,
                height: `${PHOTO_H}px`,
                transform: `scale(${activeScale})`,
                transformOrigin: "top left",
              }}
            >
              <img
                src="/assets/aistudio/VACS_Senior_Care_Assistant_Certificate_05f3d93f.png"
                alt="Visiting Angels Caregivers Solutions Master Certificate"
                className="w-full h-full object-cover pointer-events-none"
              />
              <div
                className="absolute left-0 right-0 text-center pointer-events-none"
                style={{ top: "45.5%" }}
              >
                <span
                  className="font-serif font-black tracking-wide text-[#101C46] drop-shadow-sm px-6 py-0.5 inline-block text-4xl"
                  style={{
                    fontFamily: "Georgia, serif",
                    textShadow: "0 1px 1px rgba(255,255,255,0.8)",
                  }}
                >
                  {certificate.staffName}
                </span>
              </div>
              {certificate.rank !== "SCA_I" && (
                <div
                  className="absolute left-[20%] right-[20%] text-center pointer-events-none"
                  style={{ top: "24.5%" }}
                >
                  <span className="font-serif font-black text-amber-300 text-2xl tracking-wider uppercase drop-shadow">
                    ★ {certificate.rankFullName} ({certificate.rank}) ★
                  </span>
                </div>
              )}
              <div
                className="absolute pointer-events-none flex items-center justify-center font-mono font-bold text-[#18234C] text-base"
                style={{ top: "79.2%", left: "26.2%", width: "16.8%", height: "4.2%" }}
              >
                <span className="truncate">{certificate.id}</span>
              </div>
              <div
                className="absolute pointer-events-none flex items-center justify-center font-mono font-bold text-[#18234C] text-base"
                style={{ top: "79.2%", left: "74.8%", width: "16.8%", height: "4.2%" }}
              >
                <span>{certificate.issueDate}</span>
              </div>
            </div>
          ) : (
            /* FIXED 1056x746 A4 LANDSCAPE MASTER CERTIFICATE (Scales proportionally without ever collapsing to portrait) */
            <div
              id="printable-certificate-card"
              className="relative bg-[#FAF8F5] text-[#18234C] px-12 py-9 rounded-2xl shadow-2xl border-4 border-[#CEA663] flex flex-col justify-between overflow-hidden select-none"
              style={{
                width: `${LANDSCAPE_W}px`,
                height: `${LANDSCAPE_H}px`,
                transform: `scale(${activeScale})`,
                transformOrigin: "top left",
                fontFamily: "Georgia, serif",
              }}
            >
              {/* Ornate Gold Outer Filigree Frame Accents */}
              <div className="absolute top-3 left-3 w-14 h-14 border-t-4 border-l-4 border-[#CEA663] rounded-tl-xl pointer-events-none" />
              <div className="absolute top-3 right-3 w-14 h-14 border-t-4 border-r-4 border-[#CEA663] rounded-tr-xl pointer-events-none" />
              <div className="absolute bottom-3 left-3 w-14 h-14 border-b-4 border-l-4 border-[#CEA663] rounded-bl-xl pointer-events-none" />
              <div className="absolute bottom-3 right-3 w-14 h-14 border-b-4 border-r-4 border-[#CEA663] rounded-br-xl pointer-events-none" />

              {/* Watermark Crest */}
              <div className="absolute inset-0 flex items-center justify-center opacity-[0.04] pointer-events-none">
                <Award className="w-[430px] h-[430px] text-[#18234C]" />
              </div>

              {/* TOP SECTION: Brand & Medallion */}
              <div className="relative z-10 flex items-center justify-between border-b-2 border-[#CEA663]/40 pb-3.5">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-xl bg-[#18234C] text-[#CEA663] flex items-center justify-center shadow-md font-serif font-black text-xl border-2 border-[#CEA663]">
                    V
                  </div>
                  <div>
                    <div className="text-xl font-serif font-black text-[#18234C] tracking-tight leading-none">
                      VACS
                    </div>
                    <div className="text-xs font-bold text-[#18234C] mt-0.5">
                      Visiting Angels Caregivers Solutions
                    </div>
                    <div className="text-[10px] text-[#86602B] font-semibold">
                      Nigeria Operations &amp; E-Academy
                    </div>
                  </div>
                </div>

                {/* Center Laurel Wreath Medallion */}
                <div className="w-16 h-16 rounded-full bg-gradient-to-br from-[#ECC876] via-[#CEA663] to-[#86602B] p-0.5 shadow-md flex items-center justify-center">
                  <div className="w-full h-full rounded-full bg-[#18234C] flex flex-col items-center justify-center text-[#CEA663]">
                    <ShieldCheck className="w-6 h-6" />
                    <span className="text-[7px] font-bold tracking-widest uppercase text-amber-200">
                      Verified
                    </span>
                  </div>
                </div>

                <div className="text-right">
                  <div className="font-serif italic font-bold text-xs text-[#86602B] tracking-wider">
                    Care · Support · Dignity
                  </div>
                  <div className="text-[10px] text-slate-500 font-medium mt-0.5">
                    Accredited Training Framework
                  </div>
                </div>
              </div>

              {/* MIDDLE SECTION: Rank, Recipient & Attestation */}
              <div className="relative z-10 text-center space-y-2.5 my-2">
                {/* Rank Plaque */}
                <div className="inline-block bg-[#18234C] text-amber-300 px-8 py-2 rounded-xl border-2 border-[#CEA663] shadow-md min-w-[440px]">
                  <div className="text-xl font-serif font-black tracking-wider uppercase">
                    ★ {certificate.rankFullName} ★
                  </div>
                  <div className="text-[11px] font-bold text-amber-200 tracking-widest mt-0.5 font-mono">
                    Designation Code: [{certificate.rank}]
                  </div>
                </div>

                <p className="font-serif italic text-sm text-[#18234C]">
                  This is to certify that
                </p>

                <div className="inline-block border-b-2 border-[#CEA663] pb-1 px-10 min-w-[360px]">
                  <span
                    className="font-serif font-black text-4xl text-[#18234C] tracking-wide"
                    style={{ fontFamily: "Georgia, serif" }}
                  >
                    {certificate.staffName}
                  </span>
                </div>

                <div className="text-[11px] font-mono font-bold text-slate-500 tracking-wide">
                  VACS ID / File No:{" "}
                  <span className="text-[#18234C]">{certificate.staffId}</span>
                </div>

                <p className="text-sm font-medium text-slate-700 max-w-3xl mx-auto leading-relaxed">
                  has successfully completed all required training modules and examinations, and is hereby recognized as a qualified non-medical caregiver under the VACS standard.
                </p>

                <div className="max-w-3xl mx-auto bg-white/90 px-5 py-2.5 rounded-xl border border-[#CEA663]/40 shadow-xs">
                  <p className="text-xs text-slate-700 italic leading-relaxed">
                    "{certificate.attestationText}"
                  </p>
                </div>

                <div className="inline-block bg-gradient-to-r from-[#ECC876] via-[#CEA663] to-[#ECC876] text-[#18234C] font-bold text-xs px-5 py-1 rounded-lg border border-[#86602B] shadow-xs">
                  {certificate.restrictionText}
                </div>
              </div>

              {/* LOWER MIDDLE SECTION: Verification ID & Hash */}
              <div className="relative z-10 bg-white/85 border border-[#CEA663]/50 rounded-xl px-5 py-2.5 max-w-2xl mx-auto w-full space-y-1 text-xs text-slate-700 tabular-nums shadow-xs">
                <div className="flex items-center justify-between gap-4">
                  <span className="font-bold text-[#18234C]">
                    Certificate Reference ID:
                  </span>
                  <span className="font-mono font-bold text-[#18234C] bg-amber-50 px-2.5 py-0.5 rounded border border-amber-200">
                    {certificate.id}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-4">
                  <span className="font-bold text-[#18234C]">Issue Date:</span>
                  <span className="font-semibold text-slate-800">
                    {certificate.issueDate}
                  </span>
                </div>
                {certificate.certificateHash && (
                  <div className="flex items-center justify-between gap-4 text-[10px] text-slate-500 pt-1 border-t border-slate-200">
                    <span className="font-bold">SHA-256 Hash:</span>
                    <span className="font-mono truncate max-w-[420px]">
                      {certificate.certificateHash}
                    </span>
                  </div>
                )}
              </div>

              {/* BOTTOM SECTION: Signatures & Seal (Locked 3-Column Landscape Grid) */}
              <div className="relative z-10 pt-3.5 border-t-2 border-[#CEA663]/40 space-y-2">
                <div className="grid grid-cols-3 gap-6 items-end">
                  {/* Left: Supervising Registered Nurse */}
                  <div className="text-left space-y-0.5">
                    <div className="font-serif italic font-bold text-sm text-[#18234C] border-b border-slate-400 pb-0.5 inline-block min-w-[200px]">
                      {certificate.rnApproved
                        ? certificate.rnApprovedBy
                        : "Pending RN Sign-Off"}
                    </div>
                    <div className="text-[11px] font-bold text-[#18234C]">
                      Supervising Registered Nurse
                    </div>
                    {certificate.rnApprovedAtWAT && (
                      <div className="text-[9px] text-slate-500 font-mono">
                        Verified: {certificate.rnApprovedAtWAT}
                      </div>
                    )}
                  </div>

                  {/* Center: Gold Medallion Seal */}
                  <div className="flex flex-col items-center justify-center">
                    <div className="w-12 h-12 rounded-full bg-gradient-to-br from-[#ECC876] via-[#CEA663] to-[#86602B] p-0.5 shadow-md flex items-center justify-center border border-[#18234C]">
                      <div className="w-full h-full rounded-full bg-[#18234C] flex flex-col items-center justify-center text-amber-300 text-[8px] font-black tracking-widest uppercase">
                        <span>★ VACS ★</span>
                        <span className="text-[6px] text-amber-200">SEAL</span>
                      </div>
                    </div>
                    <div className="text-[8px] font-bold text-slate-500 uppercase tracking-widest mt-1">
                      Official Seal
                    </div>
                  </div>

                  {/* Right: Authorised VACS Management Representative */}
                  <div className="text-right space-y-0.5">
                    <div className="font-serif italic font-bold text-sm text-[#18234C] border-b border-slate-400 pb-0.5 inline-block min-w-[200px]">
                      {certificate.coordinatorOrAdminApproved
                        ? certificate.approvedByName
                        : "Pending Management Sign-Off"}
                    </div>
                    <div className="text-[11px] font-bold text-[#18234C]">
                      Authorised VACS Management Representative
                    </div>
                    {certificate.approvedAtWAT && (
                      <div className="text-[9px] text-slate-500 font-mono">
                        Signed: {certificate.approvedAtWAT}
                      </div>
                    )}
                  </div>
                </div>

                {/* Footer Motto */}
                <div className="text-center pt-0.5">
                  <span className="inline-block bg-[#18234C] text-[#CEA663] font-serif italic font-bold text-xs px-6 py-1 rounded-full border border-[#CEA663] shadow-xs">
                    Caring Today. Empowering Tomorrow.
                  </span>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Workflow Approvals Status Summary (Print-Hidden) */}
      {showWorkflowStamps && (
        <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200 shadow-sm print:hidden">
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
                <div>
                  RN: {certificate.rnApproved ? "Approved" : "Awaiting RN Sign"}
                </div>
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
