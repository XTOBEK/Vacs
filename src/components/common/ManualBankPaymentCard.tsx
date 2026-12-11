import React, { useState } from "react";
import {
  Copy,
  Check,
  Building2,
  CreditCard,
  Hash,
  ShieldCheck,
  FileCheck2,
  ExternalLink,
  ChevronDown,
  ChevronUp,
  Image as ImageIcon,
} from "lucide-react";
import { formatNaira } from "../../lib/vacsTypes";
import ProofOfPaymentModal from "./ProofOfPaymentModal";

export interface ManualBankPaymentCardProps {
  reference: string;
  amountNgn: number;
  title: string;
  payerName?: string;
  payerPhone?: string;
  payerEmail?: string;
  targetType: "TUITION" | "INVOICE";
  targetId?: string;
  payerId?: string;
  onProofSubmitted?: () => void;
  className?: string;
  defaultExpandedGuide?: boolean;
}

export const OFFICIAL_CORPORATE_BANK = {
  bankName: "United Bank for Africa (UBA)",
  shortBank: "UBA",
  accountName: "VISITING ANGELS CAREGIVER SOLUTIONS",
  accountNumber: "1032081414",
  guideImage: "/assets/aistudio/Visiting_Angels_Manual_Payment_Guide_45331a11.png",
  bankLogo: "/assets/aistudio/UBA_c0d62ab0.png",
  brandLogo: "/assets/aistudio/Gemini_Generated_Image_e2bd2179.jpeg",
};

export default function ManualBankPaymentCard({
  reference,
  amountNgn,
  title,
  payerName = "",
  payerPhone = "",
  payerEmail = "",
  targetType,
  targetId,
  payerId,
  onProofSubmitted,
  className = "",
  defaultExpandedGuide = false,
}: ManualBankPaymentCardProps) {
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [showProofModal, setShowProofModal] = useState(false);
  const [showGuideImage, setShowGuideImage] = useState(defaultExpandedGuide);

  const copyToClipboard = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedField(label);
      setTimeout(() => setCopiedField(null), 2000);
    } catch {
      // ignore
    }
  };

  return (
    <div
      className={`bg-white rounded-3xl border border-[#E2E8F0] shadow-sm overflow-hidden text-[#1E293B] ${className}`}
    >
      {/* Top Banner */}
      <div className="bg-gradient-to-r from-[#212E61] via-[#1A2550] to-[#0F172A] p-5 text-white flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-white p-1.5 flex items-center justify-center shrink-0 shadow-sm">
            <img
              src={OFFICIAL_CORPORATE_BANK.bankLogo}
              alt="UBA Logo"
              className="w-full h-full object-contain"
            />
          </div>
          <div>
            <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#C89B52] text-[#212E61] uppercase tracking-wider">
              Official Corporate Bank
            </div>
            <h4 className="text-base font-bold text-white mt-0.5">
              Manual Account Payment
            </h4>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setShowGuideImage(!showGuideImage)}
          className="text-xs text-white/80 hover:text-white flex items-center gap-1 font-semibold cursor-pointer underline underline-offset-2 shrink-0"
        >
          <ImageIcon size={14} />
          <span className="hidden sm:inline">
            {showGuideImage ? "Hide Guide Flyer" : "View Payment Guide Flyer"}
          </span>
          <span className="sm:hidden">Flyer</span>
          {showGuideImage ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
        </button>
      </div>

      {/* Expandable Official Guide Flyer */}
      {showGuideImage && (
        <div className="p-4 bg-[#F8FAFC] border-b border-[#E2E8F0] flex flex-col items-center">
          <div className="max-w-md w-full rounded-2xl overflow-hidden border border-[#CBD5E1] shadow-md bg-white">
            <img
              src={OFFICIAL_CORPORATE_BANK.guideImage}
              alt="Visiting Angels UBA Manual Payment Guide"
              className="w-full h-auto object-contain"
            />
          </div>
          <p className="text-[11px] text-[#667085] mt-2 font-medium">
            Official Visiting Angels Caregivers Solutions manual transfer instruction card.
          </p>
        </div>
      )}

      {/* Bank Account Details Grid */}
      <div className="p-5 sm:p-6 space-y-4">
        {/* Account Number Box (Main Highlight) */}
        <div className="p-4 rounded-2xl bg-[#F8FAFC] border-2 border-[#E2E8F0] hover:border-[#212E61] transition-colors space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#667085] uppercase tracking-wider flex items-center gap-1.5">
              <Building2 size={14} className="text-[#212E61]" />
              Bank Name &amp; Account Number
            </span>
            <span className="text-xs font-bold text-[#D32F2F]">
              {OFFICIAL_CORPORATE_BANK.bankName}
            </span>
          </div>

          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div className="font-mono text-2xl sm:text-3xl font-extrabold text-[#212E61] tracking-wider">
              {OFFICIAL_CORPORATE_BANK.accountNumber}
            </div>
            <button
              type="button"
              onClick={() =>
                copyToClipboard(
                  OFFICIAL_CORPORATE_BANK.accountNumber,
                  "ACCOUNT_NUMBER"
                )
              }
              className="px-4 py-2 rounded-xl bg-[#212E61] hover:bg-[#1A2550] text-white text-xs font-semibold flex items-center gap-2 cursor-pointer transition-colors shadow-xs"
            >
              {copiedField === "ACCOUNT_NUMBER" ? (
                <>
                  <Check size={14} className="text-[#34D399]" />
                  <span>Copied Number!</span>
                </>
              ) : (
                <>
                  <Copy size={14} />
                  <span>Copy Account Number</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Account Name Box */}
        <div className="p-4 rounded-2xl bg-[#F8FAFC] border border-[#E2E8F0] flex items-center justify-between gap-3 flex-wrap">
          <div>
            <span className="text-[11px] font-semibold text-[#667085] uppercase tracking-wider block">
              Official Account Name
            </span>
            <span className="text-sm font-bold text-[#212E61] tracking-wide mt-0.5 block">
              {OFFICIAL_CORPORATE_BANK.accountName}
            </span>
          </div>
          <button
            type="button"
            onClick={() =>
              copyToClipboard(
                OFFICIAL_CORPORATE_BANK.accountName,
                "ACCOUNT_NAME"
              )
            }
            className="px-3.5 py-1.5 rounded-xl border border-[#CBD5E1] bg-white hover:bg-[#F1F5F9] text-[#212E61] text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors shadow-2xs"
          >
            {copiedField === "ACCOUNT_NAME" ? (
              <>
                <Check size={13} className="text-[#065F46]" />
                <span>Copied Name!</span>
              </>
            ) : (
              <>
                <Copy size={13} />
                <span>Copy Account Name</span>
              </>
            )}
          </button>
        </div>

        {/* Personalized Unique Payment Reference (Identifies WHO made WHICH payment) */}
        <div className="p-4 rounded-2xl bg-[#FEF9EE] border-2 border-[#FDE68A] space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-[#92400E] flex items-center gap-1.5">
              <Hash size={14} />
              Your Payment Reference / Narration Code
            </span>
            <span className="text-[11px] font-bold text-[#86602B] uppercase tracking-wider">
              Unique Payer Tracking
            </span>
          </div>

          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div className="font-mono text-base sm:text-lg font-extrabold text-[#212E61] bg-white px-3 py-1.5 rounded-xl border border-[#FDE68A]">
              {reference}
            </div>
            <button
              type="button"
              onClick={() => copyToClipboard(reference, "REFERENCE")}
              className="px-3.5 py-2 rounded-xl bg-[#C89B52] hover:bg-[#B38742] text-[#212E61] text-xs font-bold flex items-center gap-2 cursor-pointer transition-colors shadow-2xs"
            >
              {copiedField === "REFERENCE" ? (
                <>
                  <Check size={14} className="text-[#212E61]" />
                  <span>Copied Reference!</span>
                </>
              ) : (
                <>
                  <Copy size={14} />
                  <span>Copy Reference Code</span>
                </>
              )}
            </button>
          </div>

          <p className="text-[11px] text-[#86602B] leading-relaxed">
            <strong>Important:</strong> Paste this reference into your bank app’s transfer
            narration / remark field. This identifies your payment immediately so your
            account is verified without delay.
          </p>
        </div>

        {/* Amount Summary */}
        <div className="flex items-center justify-between p-3.5 bg-[#F8FAFC] rounded-xl border border-[#E2E8F0]">
          <div>
            <span className="text-xs text-[#667085] font-semibold block">
              Payable Amount for {title}
            </span>
            <span className="text-xl font-extrabold text-[#065F46] tabular-nums">
              {formatNaira(amountNgn)}
            </span>
          </div>
          <button
            type="button"
            onClick={() => copyToClipboard(String(amountNgn), "AMOUNT")}
            className="text-xs text-[#667085] hover:text-[#212E61] font-semibold flex items-center gap-1 cursor-pointer"
          >
            {copiedField === "AMOUNT" ? <Check size={13} className="text-[#065F46]" /> : <Copy size={13} />}
            <span>{copiedField === "AMOUNT" ? "Copied" : "Copy Amount"}</span>
          </button>
        </div>

        {/* Primary Action Button: "I Have Paid" */}
        <div className="pt-2">
          <button
            type="button"
            onClick={() => setShowProofModal(true)}
            className="w-full h-12 rounded-2xl bg-gradient-to-r from-[#065F46] to-[#047857] hover:from-[#047857] hover:to-[#065F46] text-white text-sm font-bold flex items-center justify-center gap-2.5 cursor-pointer shadow-md transition-all hover:shadow-lg"
          >
            <FileCheck2 size={18} />
            <span>I Have Paid — Upload Proof of Payment</span>
          </button>
          <p className="text-center text-[11px] text-[#667085] mt-2">
            Click above after completing your transfer to attach your receipt or screenshot.
          </p>
        </div>
      </div>

      {/* Proof Submission Modal */}
      {showProofModal && (
        <ProofOfPaymentModal
          isOpen={showProofModal}
          onClose={() => setShowProofModal(false)}
          reference={reference}
          amountNgn={amountNgn}
          title={title}
          payerName={payerName}
          payerPhone={payerPhone}
          payerEmail={payerEmail}
          targetType={targetType}
          targetId={targetId}
          payerId={payerId}
          onSuccess={() => {
            if (onProofSubmitted) onProofSubmitted();
          }}
        />
      )}
    </div>
  );
}
