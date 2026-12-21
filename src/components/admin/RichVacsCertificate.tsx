import React, { useLayoutEffect, useRef, useState } from "react";
import {
  CheckCircle2,
  Lock,
  Printer,
  ShieldCheck,
  Unlock,
} from "lucide-react";
import type { CaregiverCertificateRecord } from "../../lib/certificateEngine";
import { OFFICIAL_VACS_BRAND } from "../../lib/identityCardEngine";

interface RichVacsCertificateProps {
  certificate: CaregiverCertificateRecord;
  showWorkflowStamps?: boolean;
  onClose?: () => void;
  allowTemplateToggle?: boolean;
  zoomMultiplier?: number;
  compactToolbar?: boolean;
}

const LANDSCAPE_W = 1056;
const LANDSCAPE_H = 746; // Exact 297:210 A4 Landscape ratio

export const RichVacsCertificate: React.FC<RichVacsCertificateProps> = ({
  certificate,
  showWorkflowStamps = true,
  onClose,
  zoomMultiplier = 1,
  compactToolbar = false,
}) => {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const [containerWidth, setContainerWidth] = useState<number>(() =>
    typeof window !== "undefined" ? Math.max(260, window.innerWidth - 48) : LANDSCAPE_W
  );

  useLayoutEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const updateWidth = () => {
      if (el.clientWidth > 0) setContainerWidth(el.clientWidth);
    };
    updateWidth();
    if (typeof ResizeObserver !== "undefined") {
      const obs = new ResizeObserver(updateWidth);
      obs.observe(el);
      return () => obs.disconnect();
    }
    window.addEventListener("resize", updateWidth);
    return () => window.removeEventListener("resize", updateWidth);
  }, []);

  const fitScale = containerWidth > 0 ? Math.min(1, containerWidth / LANDSCAPE_W) : 1;
  const activeScale = Math.max(0.22, fitScale * zoomMultiplier);
  const scaledW = Math.round(LANDSCAPE_W * activeScale);
  const scaledH = Math.round(LANDSCAPE_H * activeScale);

  const isRevoked = certificate.status === "REVOKED";
  const hasCoordinatorSig = Boolean(certificate.coordinatorOrAdminApproved);
  const hasRnSig = Boolean(certificate.rnApproved);
  const hasBothSigs = hasCoordinatorSig && hasRnSig;
  const isApprovedForDownload = Boolean(certificate.superAdminApproved || certificate.hmApproved);
  const isDownloadReady = Boolean(!isRevoked && hasBothSigs && isApprovedForDownload);

  const idLabel =
    certificate.idLabel ||
    (String(certificate.staffId || "").toUpperCase().includes("-STD-")
      ? "Student ID"
      : "Staff ID");

  const displayRank =
    certificate.rank === "PCA"
      ? "NCA / HCA I (PCA)"
      : certificate.rank === "HCA"
      ? "HCA II"
      : certificate.rank === "SCA_I"
      ? "SCA I"
      : certificate.rank === "SCA_II"
      ? "SCA II"
      : "Coordinator Track";

  const handlePrint = () => {
    if (!isDownloadReady) return;
    window.print();
  };

  return (
    <div className="space-y-4 font-sans w-full min-w-0">
      {/* Toolbar */}
      {!compactToolbar && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[#212E61] text-white p-4 rounded-2xl border border-[#CEA663]/50 shadow-md print:hidden">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src={OFFICIAL_VACS_BRAND.logoPath}
              alt="VACS emblem"
              className="w-10 h-10 object-contain shrink-0"
            />
            <div className="min-w-0">
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#CEA663]">
                {isDownloadReady ? "Validated & Ready for Download" : "Awaiting Signatures or Approval"}
              </div>
              <div className="text-sm font-bold text-white flex items-center gap-2 flex-wrap">
                <span className="truncate">{certificate.staffName}</span>
                <span className="text-[11px] px-2 py-0.5 rounded bg-white/10 text-[#CEA663] font-mono">
                  {certificate.id}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {isRevoked ? (
              <span className="px-3 py-1.5 bg-red-500/20 border border-red-400/50 text-red-200 text-xs font-bold rounded-xl inline-flex items-center gap-1.5">
                <Lock className="w-3.5 h-3.5" /> Certificate Revoked
              </span>
            ) : isDownloadReady ? (
              <button
                type="button"
                onClick={handlePrint}
                className="px-4 py-2 bg-[#CEA663] hover:bg-[#b88f4d] text-[#212E61] font-extrabold rounded-xl text-xs inline-flex items-center gap-2 shadow cursor-pointer"
              >
                <Printer className="w-4 h-4" /> Download / Print A4 PDF
              </button>
            ) : (
              <span className="px-3 py-1.5 bg-amber-500/20 border border-amber-400/50 text-amber-200 text-xs font-bold rounded-xl inline-flex items-center gap-1.5">
                <Lock className="w-3.5 h-3.5" /> Download Locked
              </span>
            )}
            {onClose && (
              <button
                type="button"
                onClick={onClose}
                className="px-3 py-2 bg-white/10 hover:bg-white/20 text-white rounded-xl text-xs font-semibold cursor-pointer"
              >
                Close
              </button>
            )}
          </div>
        </div>
      )}

      {/* A4 Landscape Print Rules */}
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

      {/* Scaled A4 Landscape Certificate */}
      <div ref={stageRef} className="vacs-cert-stage w-full min-w-0 overflow-x-auto pb-1">
        <div
          className="vacs-cert-flow-box mx-auto relative"
          style={{ width: `${scaledW}px`, height: `${scaledH}px` }}
        >
          <div
            id="printable-certificate-card"
            className="relative bg-[#FFFFFF] text-[#212E61] flex flex-col justify-between overflow-hidden select-none shadow-2xl rounded-xl border-[6px] border-[#212E61]"
            style={{
              width: `${LANDSCAPE_W}px`,
              height: `${LANDSCAPE_H}px`,
              transform: `scale(${activeScale})`,
              transformOrigin: "top left",
              fontFamily: "Georgia, 'Times New Roman', serif",
            }}
          >
            {/* Inner Gold Double Frame */}
            <div className="absolute inset-[14px] border-2 border-[#CEA663] pointer-events-none" />
            <div className="absolute inset-[20px] border border-[#CEA663]/50 pointer-events-none" />

            {/* Subtle Background Emblem Watermark */}
            <img
              src={OFFICIAL_VACS_BRAND.logoPath}
              alt=""
              aria-hidden="true"
              className="absolute inset-0 m-auto w-[360px] h-[360px] object-contain opacity-[0.045] pointer-events-none"
            />

            {/* TOP HEADER BAND */}
            <div className="relative z-10 bg-[#212E61] text-white px-14 pt-7 pb-6 border-b-4 border-[#CEA663] flex items-center justify-between gap-6">
              <div className="flex items-center gap-4 min-w-0">
                <img
                  src={OFFICIAL_VACS_BRAND.logoPath}
                  alt="Visiting Angels Caregivers Solutions official emblem"
                  className="w-[72px] h-[72px] object-contain shrink-0"
                />
                <div className="min-w-0">
                  <div className="text-[28px] font-bold tracking-tight text-white leading-none">
                    Visiting Angels
                  </div>
                  <div className="text-[14px] font-semibold text-[#CEA663] tracking-wide mt-1">
                    Caregivers Solutions · Academy Registry
                  </div>
                  <div className="text-[11px] font-sans text-white/75 mt-0.5">
                    visitingangels.com.ng · Owerri, Imo State, Nigeria
                  </div>
                </div>
              </div>

              <div className="text-right shrink-0">
                <div className="text-[12px] font-sans font-bold uppercase tracking-[0.2em] text-[#CEA663]">
                  Official Certificate
                </div>
                <div className="text-[11px] font-sans font-semibold text-white/90 mt-1">
                  {isDownloadReady ? "Validated & Ready for Download" : "Pending Final Validation"}
                </div>
                <div className="mt-2 inline-block px-3 py-1 rounded bg-[#CEA663] text-[#212E61] font-sans font-extrabold text-[11px] tracking-wider uppercase">
                  {displayRank}
                </div>
              </div>
            </div>

            {/* CENTER BODY */}
            <div className="relative z-10 flex-1 px-16 py-6 flex flex-col items-center justify-center text-center space-y-4">
              <p className="text-[13px] font-sans uppercase tracking-[0.22em] text-[#86602B] font-bold">
                Certificate of Qualification &amp; Completion
              </p>

              <p className="text-[16px] italic text-[#334155]">
                This is to certify that
              </p>

              <div className="border-b-2 border-[#CEA663] pb-2 px-10 min-w-[460px] max-w-[820px]">
                <h1 className="text-[44px] font-bold text-[#212E61] leading-tight tracking-wide">
                  {certificate.staffName}
                </h1>
              </div>

              {/* Unique Staff ID / Student ID Row */}
              <div className="inline-flex items-center gap-3 px-5 py-1.5 rounded-full bg-[#F7F8FA] border border-[#CEA663]/70 font-sans text-[13px]">
                <span className="font-bold text-[#64748B]">{idLabel}:</span>
                <span className="font-mono font-extrabold text-[#212E61] tracking-wide">
                  {certificate.staffId}
                </span>
                <span className="text-[#CBD5E1]">|</span>
                <span className="font-bold text-[#64748B]">Track:</span>
                <span className="font-bold text-[#86602B]">{certificate.rankFullName}</span>
              </div>

              <p className="text-[15px] font-sans text-[#334155] max-w-[740px] leading-relaxed">
                has completed all required lessons, practical assessments, and VACS quality checks, and is recognized for the{" "}
                <strong className="text-[#212E61]">{displayRank}</strong> track.
              </p>

              <p className="text-[12.5px] font-sans italic text-[#475569] max-w-[700px] leading-relaxed">
                {certificate.attestationText}
              </p>

              {/* Metadata Grid */}
              <div className="w-full max-w-[760px] pt-2 grid grid-cols-3 gap-4 font-sans text-[12px]">
                <div className="p-2.5 rounded-lg bg-[#F7F8FA] border border-[#E6EAF0]">
                  <div className="text-[10px] uppercase tracking-wider text-[#64748B] font-bold">
                    Verification ID
                  </div>
                  <div className="font-mono font-extrabold text-[#212E61] mt-0.5 truncate">
                    {certificate.id}
                  </div>
                </div>
                <div className="p-2.5 rounded-lg bg-[#F7F8FA] border border-[#E6EAF0]">
                  <div className="text-[10px] uppercase tracking-wider text-[#64748B] font-bold">
                    Issue Date
                  </div>
                  <div className="font-bold text-[#212E61] mt-0.5">
                    {certificate.issueDate}
                  </div>
                </div>
                <div className="p-2.5 rounded-lg bg-[#F7F8FA] border border-[#E6EAF0]">
                  <div className="text-[10px] uppercase tracking-wider text-[#64748B] font-bold">
                    Validity Scope
                  </div>
                  <div className="font-bold text-[#86602B] mt-0.5 truncate">
                    {certificate.certificationStatus}
                  </div>
                </div>
              </div>
            </div>

            {/* BOTTOM DUAL VALIDATION SIGNATURES & SEAL */}
            <div className="relative z-10 px-16 pb-9 pt-2">
              <div className="grid grid-cols-12 gap-6 items-end">
                {/* Signature 1: Coordinator */}
                <div className="col-span-5 text-center space-y-1">
                  <div className="h-[34px] flex items-end justify-center border-b-2 border-[#212E61]/70 pb-1">
                    {hasCoordinatorSig ? (
                      <span className="italic font-bold text-[19px] text-[#212E61] leading-none">
                        {certificate.approvedByName || "Coordinator"}
                      </span>
                    ) : (
                      <span className="font-sans text-[11px] font-semibold text-[#94A3B8]">
                        Awaiting Coordinator Signature
                      </span>
                    )}
                  </div>
                  <div className="font-sans text-[12px] font-extrabold text-[#212E61]">
                    {certificate.approvedByTitle || "Coordinator"}
                  </div>
                  <div className="font-sans text-[10px] text-[#64748B]">
                    {hasCoordinatorSig
                      ? `Signed: ${certificate.approvedAtWAT || "Verified"}`
                      : "Signature Required"}
                  </div>
                </div>

                {/* Center Seal */}
                <div className="col-span-2 flex flex-col items-center justify-center pb-1">
                  <div className="w-[64px] h-[64px] rounded-full bg-[#212E61] border-[3px] border-[#CEA663] flex flex-col items-center justify-center text-[#CEA663] shadow-md">
                    <ShieldCheck size={24} />
                    <span className="font-sans text-[7px] font-extrabold uppercase tracking-widest mt-0.5">
                      {isDownloadReady ? "Validated" : "Pending"}
                    </span>
                  </div>
                </div>

                {/* Signature 2: RN Supervisor */}
                <div className="col-span-5 text-center space-y-1">
                  <div className="h-[34px] flex items-end justify-center border-b-2 border-[#212E61]/70 pb-1">
                    {hasRnSig ? (
                      <span className="italic font-bold text-[19px] text-[#212E61] leading-none">
                        {certificate.rnApprovedBy || "RN Supervisor"}
                      </span>
                    ) : (
                      <span className="font-sans text-[11px] font-semibold text-[#94A3B8]">
                        Awaiting RN Supervisor Signature
                      </span>
                    )}
                  </div>
                  <div className="font-sans text-[12px] font-extrabold text-[#212E61]">
                    {certificate.rnApprovedTitle || "RN Supervisor"}
                  </div>
                  <div className="font-sans text-[10px] text-[#64748B]">
                    {hasRnSig
                      ? `Signed: ${certificate.rnApprovedAtWAT || "Verified"}`
                      : "Signature Required"}
                  </div>
                </div>
              </div>

              <div className="mt-4 pt-2 border-t border-[#CEA663]/40 flex items-center justify-between font-sans text-[10px] text-[#64748B]">
                <span>Care · Dignity · Always</span>
                <span className="font-mono">Verify: visitingangels.com.ng/verify-certificate?ref={certificate.id}</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Workflow Status Strip */}
      {showWorkflowStamps && (
        <div className="bg-white p-4 sm:p-5 rounded-2xl border border-[#E6EAF0] shadow-xs print:hidden">
          <div className="text-xs font-bold text-[#212E61] mb-3 flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[#CEA663]" />
            <span>Certificate Approval Checklist</span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
            <div
              className={`p-3.5 rounded-xl border ${
                hasCoordinatorSig
                  ? "bg-[#D1FAE5] border-[#A7F3D0] text-[#065F46]"
                  : "bg-[#FEF3C7] border-[#FDE68A] text-[#92400E]"
              }`}
            >
              <div className="font-bold flex items-center justify-between">
                <span>1. Coordinator Signature</span>
                {hasCoordinatorSig ? <CheckCircle2 size={15} /> : <Lock size={14} />}
              </div>
              <p className="text-[11px] mt-1">
                {hasCoordinatorSig ? certificate.approvedByName : "Waiting for Coordinator to sign"}
              </p>
            </div>

            <div
              className={`p-3.5 rounded-xl border ${
                hasRnSig
                  ? "bg-[#D1FAE5] border-[#A7F3D0] text-[#065F46]"
                  : "bg-[#FEF3C7] border-[#FDE68A] text-[#92400E]"
              }`}
            >
              <div className="font-bold flex items-center justify-between">
                <span>2. RN Supervisor Signature</span>
                {hasRnSig ? <CheckCircle2 size={15} /> : <Lock size={14} />}
              </div>
              <p className="text-[11px] mt-1">
                {hasRnSig ? certificate.rnApprovedBy : "Waiting for RN Supervisor to sign"}
              </p>
            </div>

            <div
              className={`p-3.5 rounded-xl border ${
                isApprovedForDownload
                  ? "bg-[#D1FAE5] border-[#A7F3D0] text-[#065F46]"
                  : "bg-[#FEF3C7] border-[#FDE68A] text-[#92400E]"
              }`}
            >
              <div className="font-bold flex items-center justify-between">
                <span>3. HM / Super Admin Approval</span>
                {isApprovedForDownload ? <Unlock size={15} /> : <Lock size={14} />}
              </div>
              <p className="text-[11px] mt-1">
                {isDownloadReady
                  ? "Validated & Ready for Download"
                  : isApprovedForDownload
                  ? "Approved — waiting for both signatures"
                  : "Locked until HM or Super Admin approves"}
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
