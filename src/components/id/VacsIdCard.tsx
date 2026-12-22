import React, { useMemo } from "react";
import { QRCodeSVG } from "qrcode.react";
import { Globe, GraduationCap, Mail, MapPin, Phone } from "lucide-react";
import { encodeCode39Bars } from "../../lib/barcodeSvg";
import {
  OFFICIAL_VACS_BRAND,
  formatIdDateLabel,
  getPublicVerificationUrl,
  getStatusBadgeStyle,
  type IdentityCardRecord,
} from "../../lib/identityCardEngine";
import { cn } from "../../lib/utils";

/**
 * Physical CR80 PVC ID Card dimensions:
 * 3.375 × 2.125 inches (85.6 × 54 mm) — exact 1.5882:1 aspect ratio.
 * Uses the untouched official VACS emblem (/assets/vacs-emblem.png).
 */
export const CR80_WIDTH_PX = 506;
export const CR80_HEIGHT_PX = 319;

interface VacsIdCardProps {
  card: IdentityCardRecord;
  side?: "FRONT" | "BACK" | "BOTH";
  scale?: number;
  className?: string;
  showPrintHints?: boolean;
}

function BarcodeStrip({ value }: { value: string }) {
  const { bars, totalWidth, sanitizedValue } = useMemo(
    () => encodeCode39Bars(value),
    [value]
  );

  return (
    <div className="flex flex-col items-center">
      <svg
        viewBox={`0 0 ${totalWidth} 38`}
        className="w-full h-[34px]"
        preserveAspectRatio="none"
        role="img"
        aria-label={`Barcode ${sanitizedValue}`}
      >
        {bars.map((bar, idx) => (
          <rect
            key={idx}
            x={bar.x}
            y={0}
            width={bar.width}
            height={38}
            fill="#111827"
          />
        ))}
      </svg>
      <span className="mt-0.5 text-[10px] font-mono font-bold tracking-wider text-[#111827]">
        {sanitizedValue}
      </span>
    </div>
  );
}

function VacsCardFront({ card }: { card: IdentityCardRecord }) {
  const isStaff = card.cardType === "STAFF";
  const statusStyle = getStatusBadgeStyle(card.status);
  const verifyUrl = getPublicVerificationUrl(card.verificationToken || card.uniqueId);
  const initials = (card.fullName || "V")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0])
    .join("")
    .toUpperCase();

  return (
    <div
      className="vacs-cr80-card relative overflow-hidden rounded-[14px] shadow-xl border border-[#CEA663]/50 bg-white select-none flex flex-col justify-between"
      style={{
        width: `${CR80_WIDTH_PX}px`,
        height: `${CR80_HEIGHT_PX}px`,
        fontFamily: "'Inter', system-ui, -apple-system, sans-serif",
      }}
    >
      {/* Subtle watermark emblem in right-center background */}
      <img
        src={OFFICIAL_VACS_BRAND.logoPath}
        alt=""
        aria-hidden="true"
        className="absolute right-[66px] top-[88px] w-[145px] h-[145px] object-contain opacity-[0.07] pointer-events-none"
      />

      {/* TOP NAVY WAVE HEADER */}
      <div className="relative h-[80px] shrink-0">
        <svg
          viewBox="0 0 506 86"
          className="absolute inset-0 w-full h-full"
          preserveAspectRatio="none"
        >
          <path d="M0,0 H506 V62 Q380,46 270,66 Q140,86 0,66 Z" fill="#CEA663" />
          <path d="M0,62 Q140,82 270,62 Q380,42 506,58 V66 Q380,50 270,70 Q140,90 0,70 Z" fill="#A3C7CF" opacity="0.7" />
          <path d="M0,0 H506 V54 Q375,38 265,58 Q138,78 0,58 Z" fill="#212E61" />
        </svg>

        <div className="relative z-10 h-[62px] px-4 pt-2 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <img
              src={OFFICIAL_VACS_BRAND.logoPath}
              alt="Visiting Angels Caregivers Solutions official emblem"
              className="w-[46px] h-[46px] object-contain shrink-0"
            />
            <div className="min-w-0">
              <div
                className="text-[19px] font-bold leading-none text-white tracking-tight"
                style={{ fontFamily: "Georgia, serif" }}
              >
                Visiting Angels
              </div>
              <div className="text-[11px] font-semibold text-white/95 leading-tight mt-0.5 truncate">
                {isStaff ? "Caregivers Solutions" : "Caregivers Solutions"}
              </div>
            </div>
          </div>

          <div className="h-[40px] w-[1.5px] bg-[#CEA663] shrink-0" />

          <div className="text-right shrink-0 min-w-[108px]">
            {isStaff ? (
              <>
                <div className="text-[12px] font-extrabold tracking-wider text-white leading-tight uppercase">
                  STAFF
                </div>
                <div className="text-[10.5px] font-bold tracking-wider text-white/95 leading-tight uppercase">
                  IDENTITY CARD
                </div>
              </>
            ) : (
              <div className="flex flex-col items-center">
                <GraduationCap size={17} className="text-[#CEA663] -mb-0.5" />
                <div className="text-[10px] font-extrabold tracking-wider text-white leading-tight uppercase">
                  VACS ACADEMY
                </div>
                <div className="text-[9.5px] font-bold tracking-wider text-[#CEA663] leading-tight uppercase">
                  STUDENT ID CARD
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* MAIN BODY */}
      <div className="relative z-10 flex-1 px-4 pt-1 pb-1.5 flex items-center gap-3.5 min-h-0">
        {/* Left Portrait Photo Frame */}
        <div className="relative w-[118px] h-[142px] rounded-[12px] border-[2.5px] border-[#CEA663] bg-[#F7F8FA] overflow-hidden shrink-0 shadow-sm flex items-center justify-center">
          {card.photoUrl ? (
            <img
              src={card.photoUrl}
              alt={card.fullName}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover object-top"
            />
          ) : (
            <div className="w-full h-full bg-[#EEF2F7] flex flex-col items-center justify-center text-[#212E61]">
              <span className="text-3xl font-extrabold">{initials}</span>
              <span className="text-[9px] font-semibold text-[#64748B] mt-1">
                Photo Pending
              </span>
            </div>
          )}
          {/* Subtle corner emblem badge */}
          <div className="absolute bottom-1 right-1 w-6 h-6 rounded-full bg-[#212E61]/90 border border-[#CEA663] flex items-center justify-center p-0.5">
            <img
              src={OFFICIAL_VACS_BRAND.logoPath}
              alt=""
              aria-hidden="true"
              className="w-full h-full object-contain"
            />
          </div>
        </div>

        {/* Center Details */}
        <div className="flex-1 min-w-0 space-y-1">
          <div>
            <h3 className="text-[19px] font-extrabold text-[#212E61] leading-tight truncate">
              {card.fullName}
            </h3>
            <p className="text-[11.5px] font-semibold text-[#212E61]/85 leading-tight truncate">
              {card.designation}
            </p>
          </div>

          {/* Permanent Gold ID Badge */}
          <div
            className="inline-block px-3 py-0.5 rounded-[7px] font-mono text-[12.5px] font-extrabold text-[#18234C] tracking-wide shadow-xs"
            style={{
              background: "linear-gradient(90deg, #E4C788 0%, #CEA663 50%, #D9B774 100%)",
              border: "1px solid #86602B",
            }}
          >
            {card.uniqueId}
          </div>

          {/* Structured Key-Value Rows */}
          <div className="pt-1 space-y-[2.5px] text-[10.5px] leading-snug text-[#1E293B]">
            {isStaff ? (
              <>
                <div className="flex gap-1.5">
                  <span className="w-[72px] shrink-0 font-semibold text-[#475569]">Department</span>
                  <span className="font-bold truncate">: {card.department || "Care Services"}</span>
                </div>
                <div className="flex gap-1.5">
                  <span className="w-[72px] shrink-0 font-semibold text-[#475569]">State</span>
                  <span className="font-bold truncate">: {card.stateOfAssignment || "Imo State"}</span>
                </div>
                <div className="flex gap-1.5">
                  <span className="w-[72px] shrink-0 font-semibold text-[#475569]">Joining Date</span>
                  <span className="font-bold truncate">: {formatIdDateLabel(card.joiningDate)}</span>
                </div>
              </>
            ) : (
              <>
                <div className="flex gap-1.5">
                  <span className="w-[76px] shrink-0 font-semibold text-[#475569]">Programme</span>
                  <span className="font-bold truncate">: {card.programme || "HCA"}</span>
                </div>
                <div className="flex gap-1.5">
                  <span className="w-[76px] shrink-0 font-semibold text-[#475569]">Joining Date</span>
                  <span className="font-bold truncate">: {formatIdDateLabel(card.joiningDate)}</span>
                </div>
                <div className="flex gap-1.5">
                  <span className="w-[76px] shrink-0 font-semibold text-[#475569]">Training Start</span>
                  <span className="font-bold truncate">
                    : {formatIdDateLabel(card.trainingStartDate || card.joiningDate)}
                  </span>
                </div>
              </>
            )}
            <div className="flex items-center gap-1.5 pt-0.5">
              <span className={cn("shrink-0 font-semibold text-[#475569]", isStaff ? "w-[72px]" : "w-[76px]")}>
                Status
              </span>
              <span className="font-bold">:</span>
              <span
                className="px-2 py-[1px] rounded text-[9.5px] font-bold leading-tight"
                style={{ backgroundColor: statusStyle.bg, color: statusStyle.text }}
              >
                {statusStyle.label}
              </span>
            </div>
          </div>
        </div>

        {/* Right Live QR Verification Area */}
        <div className="w-[90px] shrink-0 flex flex-col items-center justify-center">
          <div className="p-1.5 bg-white border border-[#CBD5E1] rounded-t-[8px] rounded-b-none shadow-xs">
            <QRCodeSVG value={verifyUrl} size={68} level="M" includeMargin={false} />
          </div>
          <div className="w-full py-[3px] bg-[#212E61] text-white text-center text-[9.5px] font-bold tracking-wide rounded-b-[8px]">
            Verify ID
          </div>
        </div>
      </div>

      {/* BOTTOM NAVY + GOLD FOOTER WITH SIGNATURE LINE */}
      <div className="relative h-[58px] shrink-0">
        <svg
          viewBox="0 0 506 60"
          className="absolute inset-0 w-full h-full"
          preserveAspectRatio="none"
        >
          <path d="M0,14 Q140,4 285,22 Q405,36 506,12 V60 H0 Z" fill="#CEA663" />
          <path d="M0,22 Q140,12 285,30 Q405,44 506,20 V60 H0 Z" fill="#212E61" />
          {/* Signature gold ribbon corner on bottom right */}
          <path d="M352,60 L378,20 H506 V60 Z" fill="url(#goldCornerGrad)" />
          <defs>
            <linearGradient id="goldCornerGrad" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#F3E3BD" />
              <stop offset="55%" stopColor="#CEA663" />
              <stop offset="100%" stopColor="#A67E38" />
            </linearGradient>
          </defs>
        </svg>

        <div className="relative z-10 h-full px-5 flex items-end justify-between pb-2.5">
          <div
            className="text-[17px] italic font-semibold text-[#E8C984] tracking-wide leading-none mb-1"
            style={{ fontFamily: "Georgia, serif" }}
          >
            {isStaff ? OFFICIAL_VACS_BRAND.staffMotto : OFFICIAL_VACS_BRAND.studentMotto}
          </div>

          <div className="text-center w-[112px] shrink-0 mr-1">
            <div className="border-b border-[#212E61] pb-0.5 mb-0.5">
              <span
                className="text-[11px] italic font-bold text-[#212E61]/90"
                style={{ fontFamily: "Georgia, serif" }}
              >
                {isStaff ? "Authorized" : "Verified"}
              </span>
            </div>
            <div className="text-[9.5px] font-extrabold text-[#18234C] leading-none">
              {isStaff ? "HR Director" : "Academy Head"}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function VacsCardBack({ card }: { card: IdentityCardRecord }) {
  const isStaff = card.cardType === "STAFF";

  return (
    <div
      className="vacs-cr80-card relative overflow-hidden rounded-[14px] shadow-xl border border-[#CEA663]/50 bg-white select-none flex flex-col justify-between"
      style={{
        width: `${CR80_WIDTH_PX}px`,
        height: `${CR80_HEIGHT_PX}px`,
        fontFamily: "'Inter', system-ui, -apple-system, sans-serif",
      }}
    >
      {/* Top Navy Header */}
      <div className="relative h-[68px] shrink-0">
        <svg
          viewBox="0 0 506 72"
          className="absolute inset-0 w-full h-full"
          preserveAspectRatio="none"
        >
          <path d="M0,0 H506 V58 Q370,44 250,62 Q130,72 0,56 Z" fill="#CEA663" />
          <path d="M0,0 H506 V52 Q370,38 250,55 Q130,66 0,50 Z" fill="#212E61" />
        </svg>
        <div className="relative z-10 h-[56px] px-4 pt-1 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <img
              src={OFFICIAL_VACS_BRAND.logoPath}
              alt="VACS emblem"
              className="w-[38px] h-[38px] object-contain shrink-0"
            />
            <div
              className="text-[15.5px] font-bold text-white leading-tight truncate"
              style={{ fontFamily: "Georgia, serif" }}
            >
              {isStaff ? OFFICIAL_VACS_BRAND.companyName : OFFICIAL_VACS_BRAND.academyName}
            </div>
          </div>

          <div className="h-[32px] w-[1.5px] bg-[#CEA663] shrink-0" />

          <div className="text-right shrink-0">
            <div className="text-[11px] font-bold text-white leading-tight">
              {isStaff ? "Staff ID Card" : "Student ID Card"}
            </div>
            <div className="text-[10px] font-semibold text-[#CEA663] leading-tight">
              — Back Side
            </div>
          </div>
        </div>
      </div>

      {/* Middle 2-Column Content */}
      <div className="relative z-10 flex-1 px-5 py-2 grid grid-cols-12 gap-4 items-center">
        {/* Left: Official Contact Info */}
        <div className="col-span-6 space-y-2.5 text-[11px] text-[#1E293B]">
          <div className="flex items-center gap-2.5">
            <Phone size={14} className="text-[#212E61] shrink-0" />
            <span className="font-semibold tabular-nums">{OFFICIAL_VACS_BRAND.phone}</span>
          </div>
          <div className="flex items-center gap-2.5">
            <Mail size={14} className="text-[#212E61] shrink-0" />
            <span className="font-semibold truncate">
              {isStaff ? OFFICIAL_VACS_BRAND.hrEmail : OFFICIAL_VACS_BRAND.academyEmail}
            </span>
          </div>
          <div className="flex items-center gap-2.5">
            <Globe size={14} className="text-[#212E61] shrink-0" />
            <span className="font-semibold truncate">{OFFICIAL_VACS_BRAND.website}</span>
          </div>
          <div className="flex items-start gap-2.5">
            <MapPin size={14} className="text-[#212E61] shrink-0 mt-0.5" />
            <span className="font-medium leading-snug text-[10.5px]">
              {OFFICIAL_VACS_BRAND.address}
            </span>
          </div>
        </div>

        {/* Right: Certification Statement + Barcode */}
        <div className="col-span-6 border-l border-[#CEA663] pl-4 flex flex-col justify-between h-full py-1 text-center">
          <div className="space-y-2">
            <p className="text-[10.5px] font-semibold text-[#212E61] leading-snug">
              {isStaff
                ? "This ID certifies the holder as an employee of Visiting Angels Caregivers Solutions (VACS)."
                : "This ID certifies the holder as an enrolled student of VACS Academy."}
            </p>
            <p className="text-[10px] text-[#334155] leading-tight">
              For support, contact:
              <br />
              <strong className="text-[#212E61]">
                {isStaff ? "HR Department" : "Academy Secretariat"}
              </strong>
            </p>
          </div>

          <div className="pt-2">
            <BarcodeStrip value={card.uniqueId} />
          </div>
        </div>
      </div>

      {/* Bottom Gold & Navy Wave */}
      <div className="relative h-[48px] shrink-0">
        <svg
          viewBox="0 0 506 50"
          className="absolute inset-0 w-full h-full"
          preserveAspectRatio="none"
        >
          <path d="M0,10 Q135,-2 260,18 Q390,38 506,12 V50 H0 Z" fill="#CEA663" />
          <path d="M0,26 Q135,44 270,28 Q395,12 506,24 V50 H0 Z" fill="#212E61" />
        </svg>
        <div className="relative z-10 h-full px-5 flex items-end justify-between pb-2">
          <span className="text-[10.5px] font-bold text-[#18234C] drop-shadow-[0_1px_0_rgba(255,255,255,0.6)]">
            {isStaff
              ? "Property of VACS — Return if found"
              : "Building a Professional Care Workforce"}
          </span>
          <span className="text-[9.5px] font-semibold text-white/90">
            {isStaff ? "Property of VACS" : "Academy Credential"}
          </span>
        </div>
      </div>
    </div>
  );
}

export const VacsIdCard: React.FC<VacsIdCardProps> = ({
  card,
  side = "BOTH",
  scale = 1,
  className,
  showPrintHints = false,
}) => {
  const scaledW = Math.round(CR80_WIDTH_PX * scale);
  const scaledH = Math.round(CR80_HEIGHT_PX * scale);

  const renderScaled = (node: React.ReactNode, key: string) => (
    <div
      key={key}
      className="vacs-cr80-print-slot shrink-0"
      style={{ width: `${scaledW}px`, height: `${scaledH}px` }}
    >
      <div
        className="vacs-cr80-scale-inner"
        style={{
          width: `${CR80_WIDTH_PX}px`,
          height: `${CR80_HEIGHT_PX}px`,
          transform: `scale(${scale})`,
          transformOrigin: "top left",
        }}
      >
        {node}
      </div>
    </div>
  );

  return (
    <div className={cn("space-y-2 vacs-cr80-print-sheet", className)}>
      <style>{`
        @media print {
          @page {
            size: landscape;
            margin: 8mm;
          }
          body * {
            visibility: hidden !important;
          }
          .vacs-cr80-print-sheet,
          .vacs-cr80-print-sheet * {
            visibility: visible !important;
          }
          .vacs-cr80-print-sheet {
            position: fixed !important;
            inset: 0 !important;
            width: 100% !important;
            padding: 6mm !important;
            margin: 0 !important;
            background: #FFFFFF !important;
            z-index: 99999 !important;
          }
          .vacs-cr80-print-row {
            display: flex !important;
            flex-wrap: wrap !important;
            align-items: flex-start !important;
            justify-content: center !important;
            gap: 6mm !important;
          }
          .vacs-cr80-print-slot,
          .vacs-cr80-scale-inner {
            width: 85.6mm !important;
            height: 54mm !important;
            transform: none !important;
            margin: 0 !important;
            padding: 0 !important;
            overflow: visible !important;
          }
          .vacs-cr80-print-card {
            width: 85.6mm !important;
            height: 54mm !important;
            border-radius: 3.18mm !important;
            box-shadow: none !important;
            page-break-inside: avoid !important;
            break-inside: avoid !important;
            print-color-adjust: exact !important;
            -webkit-print-color-adjust: exact !important;
          }
        }
      `}</style>
      <div className="vacs-cr80-print-row flex flex-wrap items-center justify-center gap-4">
        {(side === "FRONT" || side === "BOTH") &&
          renderScaled(<VacsCardFront card={card} />, "front")}
        {(side === "BACK" || side === "BOTH") &&
          renderScaled(<VacsCardBack card={card} />, "back")}
      </div>
      {showPrintHints && (
        <p className="text-[11px] text-center text-[#667085] print:hidden">
          Standard CR80 PVC size: 3.375 × 2.125 inches (85.6 × 54 mm) · Scan QR to verify live status
        </p>
      )}
    </div>
  );
};
