import React, { useState } from "react";
import {
  X,
  Upload,
  CheckCircle2,
  Copy,
  Check,
  Building2,
  Clock,
  Phone,
  User,
  AlertCircle,
  FileText,
  Image as ImageIcon,
} from "lucide-react";
import { formatNaira } from "../../lib/vacsTypes";

export interface ProofOfPaymentModalProps {
  isOpen: boolean;
  onClose: () => void;
  reference: string;
  amountNgn: number;
  title: string;
  payerName?: string;
  payerPhone?: string;
  payerEmail?: string;
  targetType: "TUITION" | "INVOICE";
  targetId?: string;
  payerId?: string;
  onSuccess?: () => void;
}

const COMMON_NIGERIAN_BANKS = [
  "United Bank for Africa (UBA)",
  "Access Bank",
  "GTBank (Guaranty Trust Bank)",
  "Zenith Bank",
  "First Bank of Nigeria",
  "Kuda Bank",
  "OPay",
  "Palmpay",
  "Stanbic IBTC Bank",
  "Fidelity Bank",
  "FCMB",
  "Union Bank",
  "Sterling Bank",
  "Wema Bank / ALAT",
  "Polaris Bank",
  "Moniepoint",
  "Other Bank / Microfinance",
];

export default function ProofOfPaymentModal({
  isOpen,
  onClose,
  reference,
  amountNgn,
  title,
  payerName: initialPayerName = "",
  payerPhone: initialPayerPhone = "",
  payerEmail: initialPayerEmail = "",
  targetType,
  targetId,
  payerId,
  onSuccess,
}: ProofOfPaymentModalProps) {
  const [payerName, setPayerName] = useState(initialPayerName);
  const [payerPhone, setPayerPhone] = useState(initialPayerPhone);
  const [payerEmail, setPayerEmail] = useState(initialPayerEmail);
  const [senderBank, setSenderBank] = useState("United Bank for Africa (UBA)");
  const [senderAccountName, setSenderAccountName] = useState(initialPayerName);
  const [transferDate, setTransferDate] = useState(() =>
    new Date().toISOString().slice(0, 16)
  );
  const [notes, setNotes] = useState("");
  const [receiptBase64, setReceiptBase64] = useState<string | null>(null);
  const [receiptFileName, setReceiptFileName] = useState<string | null>(null);

  const [copiedRef, setCopiedRef] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submittedSuccess, setSubmittedSuccess] = useState(false);

  if (!isOpen) return null;

  const handleCopyRef = async () => {
    try {
      await navigator.clipboard.writeText(reference);
      setCopiedRef(true);
      setTimeout(() => setCopiedRef(false), 2000);
    } catch {
      // fallback
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 5 * 1024 * 1024) {
      setErrorMsg("Receipt image must be smaller than 5MB.");
      return;
    }

    setReceiptFileName(file.name);
    setErrorMsg(null);

    const reader = new FileReader();
    reader.onload = () => {
      setReceiptBase64(String(reader.result || ""));
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!payerName.trim()) {
      setErrorMsg("Please provide the payer name.");
      return;
    }
    if (!payerPhone.trim()) {
      setErrorMsg("Please provide your WhatsApp or phone number for verification.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/payments/proof-of-payment", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          reference,
          amountNgn,
          title,
          payerName: payerName.trim(),
          payerPhone: payerPhone.trim(),
          payerEmail: payerEmail.trim(),
          targetType,
          targetId: targetId || reference,
          payerId,
          senderBankName: senderBank,
          senderAccountName: senderAccountName.trim() || payerName.trim(),
          proofImageData: receiptBase64 || "",
          notes: notes.trim(),
          transferDate,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.message || "Failed to submit payment proof.");
      }

      setSubmittedSuccess(true);
      if (onSuccess) onSuccess();
    } catch (err: any) {
      setErrorMsg(err?.message || "Could not submit proof. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[120] bg-[#212E61]/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white rounded-3xl border border-[#E6EAF0] max-w-lg w-full p-6 sm:p-7 shadow-2xl space-y-5 my-6 text-[#1E293B]">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-[#F1F5F9] pb-4">
          <div>
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#FEF3C7] text-[#92400E] border border-[#FDE68A] uppercase tracking-wider">
              <FileText size={12} />
              Manual Bank Payment
            </div>
            <h3 className="text-xl font-bold text-[#212E61] mt-1.5">
              I Have Paid — Submit Proof
            </h3>
            <p className="text-xs text-[#667085] mt-0.5 font-medium">
              Submit your bank receipt so the accounts desk can verify and unlock your access.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-xl text-[#667085] hover:bg-[#F1F5F9] flex items-center justify-center transition-colors cursor-pointer"
            aria-label="Close dialog"
          >
            <X size={18} />
          </button>
        </div>

        {submittedSuccess ? (
          <div className="py-6 text-center space-y-4">
            <div className="w-16 h-16 bg-[#D1FAE5] text-[#065F46] rounded-2xl flex items-center justify-center mx-auto shadow-sm border border-[#A7F3D0]">
              <CheckCircle2 size={36} />
            </div>
            <div>
              <h4 className="text-lg font-bold text-[#212E61]">
                Payment Proof Received!
              </h4>
              <p className="text-xs text-[#475569] mt-1 max-w-sm mx-auto leading-relaxed">
                Thank you. We have recorded your submission for reference{" "}
                <strong className="text-[#212E61] font-mono">{reference}</strong>.
                Our accounts desk verifies direct transfers within 15–30 minutes during business hours.
              </p>
            </div>

            <div className="p-4 bg-[#F8FAFC] border border-[#E2E8F0] rounded-2xl text-left text-xs space-y-2">
              <div className="flex justify-between">
                <span className="text-[#667085]">Reference:</span>
                <span className="font-mono font-bold text-[#212E61]">{reference}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#667085]">Amount Paid:</span>
                <span className="font-bold text-[#065F46]">{formatNaira(amountNgn)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#667085]">Sender Bank:</span>
                <span className="font-medium text-[#1E293B]">{senderBank}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#667085]">Status:</span>
                <span className="px-2 py-0.5 rounded font-bold bg-[#FEF3C7] text-[#92400E]">
                  UNDER REVIEW
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="w-full h-11 rounded-xl bg-[#212E61] hover:bg-[#1A2550] text-white text-xs font-semibold cursor-pointer transition-colors shadow-sm"
            >
              Done &amp; Return to Dashboard
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            {errorMsg && (
              <div className="p-3 bg-[#FEE2E2] border border-[#FECACA] rounded-xl text-xs font-semibold text-[#991B1B] flex items-center gap-2">
                <AlertCircle size={15} className="shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            {/* Reference & Target Header Card */}
            <div className="p-4 rounded-2xl bg-[#F8FAFC] border border-[#E2E8F0] space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[#667085]">Target Purpose</span>
                <span className="text-xs font-bold text-[#212E61]">{title}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[#667085]">Amount to Confirm</span>
                <span className="text-sm font-bold text-[#065F46] tabular-nums">
                  {formatNaira(amountNgn)}
                </span>
              </div>
              <div className="pt-2 border-t border-[#E2E8F0] flex items-center justify-between">
                <div>
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[#667085]">
                    Your Payment Reference
                  </span>
                  <div className="text-xs font-mono font-bold text-[#212E61] mt-0.5">
                    {reference}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleCopyRef}
                  className="px-2.5 py-1.5 rounded-lg bg-white border border-[#CBD5E1] hover:border-[#212E61] text-[11px] font-semibold text-[#212E61] flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  {copiedRef ? <Check size={12} className="text-[#065F46]" /> : <Copy size={12} />}
                  <span>{copiedRef ? "Copied" : "Copy"}</span>
                </button>
              </div>
            </div>

            {/* Payer Details */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[#475569] mb-1">
                  Payer / Student Name *
                </label>
                <div className="relative">
                  <User size={15} className="absolute left-3 top-3 text-[#94A3B8]" />
                  <input
                    type="text"
                    value={payerName}
                    onChange={(e) => setPayerName(e.target.value)}
                    required
                    placeholder="Full Name"
                    className="w-full h-10 bg-white border border-[#CBD5E1] rounded-xl pl-9 pr-3 text-xs font-medium focus:border-[#212E61] outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#475569] mb-1">
                  WhatsApp / Phone *
                </label>
                <div className="relative">
                  <Phone size={15} className="absolute left-3 top-3 text-[#94A3B8]" />
                  <input
                    type="tel"
                    value={payerPhone}
                    onChange={(e) => setPayerPhone(e.target.value)}
                    required
                    placeholder="080... or +234..."
                    className="w-full h-10 bg-white border border-[#CBD5E1] rounded-xl pl-9 pr-3 text-xs font-medium focus:border-[#212E61] outline-none"
                  />
                </div>
              </div>
            </div>

            {/* Bank Transfer Details */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[#475569] mb-1">
                  Bank You Paid From *
                </label>
                <select
                  value={senderBank}
                  onChange={(e) => setSenderBank(e.target.value)}
                  className="w-full h-10 bg-white border border-[#CBD5E1] rounded-xl px-3 text-xs font-medium focus:border-[#212E61] outline-none"
                >
                  {COMMON_NIGERIAN_BANKS.map((b) => (
                    <option key={b} value={b}>
                      {b}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#475569] mb-1">
                  Sender Account Name *
                </label>
                <input
                  type="text"
                  value={senderAccountName}
                  onChange={(e) => setSenderAccountName(e.target.value)}
                  required
                  placeholder="Name on your bank account"
                  className="w-full h-10 bg-white border border-[#CBD5E1] rounded-xl px-3 text-xs font-medium focus:border-[#212E61] outline-none"
                />
              </div>
            </div>

            {/* Date & Additional Notes */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[#475569] mb-1">
                  Transfer Date &amp; Time
                </label>
                <input
                  type="datetime-local"
                  value={transferDate}
                  onChange={(e) => setTransferDate(e.target.value)}
                  className="w-full h-10 bg-white border border-[#CBD5E1] rounded-xl px-3 text-xs font-medium focus:border-[#212E61] outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#475569] mb-1">
                  Bank Session ID / Memo Note
                </label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="e.g. UBA mobile transfer session 1029..."
                  className="w-full h-10 bg-white border border-[#CBD5E1] rounded-xl px-3 text-xs font-medium focus:border-[#212E61] outline-none"
                />
              </div>
            </div>

            {/* Receipt Image / PDF Upload */}
            <div>
              <label className="block text-xs font-semibold text-[#475569] mb-1">
                Upload Proof Receipt / Screenshot
              </label>
              <div className="border-2 border-dashed border-[#CBD5E1] hover:border-[#212E61] rounded-2xl p-4 text-center bg-[#F8FAFC] transition-colors relative">
                {receiptBase64 ? (
                  <div className="space-y-2">
                    <div className="w-20 h-20 mx-auto rounded-xl overflow-hidden border border-[#CBD5E1] bg-white flex items-center justify-center shadow-xs">
                      <img
                        src={receiptBase64}
                        alt="Receipt preview"
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <p className="text-xs font-bold text-[#212E61] truncate max-w-xs mx-auto">
                      {receiptFileName || "Receipt attached"}
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setReceiptBase64(null);
                        setReceiptFileName(null);
                      }}
                      className="text-[11px] font-semibold text-[#991B1B] hover:underline"
                    >
                      Remove and choose another
                    </button>
                  </div>
                ) : (
                  <div>
                    <Upload size={24} className="mx-auto text-[#667085] mb-1" />
                    <p className="text-xs font-semibold text-[#212E61]">
                      Click to upload bank transfer screenshot or PDF
                    </p>
                    <p className="text-[11px] text-[#667085] mt-0.5">
                      PNG, JPG, JPEG up to 5MB (Receipt alert / screenshot)
                    </p>
                  </div>
                )}
                <input
                  type="file"
                  accept="image/*,application/pdf"
                  onChange={handleFileChange}
                  className={`absolute inset-0 opacity-0 cursor-pointer ${
                    receiptBase64 ? "pointer-events-none" : ""
                  }`}
                />
              </div>
            </div>

            {/* Actions */}
            <div className="flex gap-3 pt-2">
              <button
                type="button"
                onClick={onClose}
                disabled={submitting}
                className="flex-1 h-11 rounded-xl border border-[#CBD5E1] text-[#475569] hover:bg-[#F8FAFC] text-xs font-semibold cursor-pointer transition-colors"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="flex-1 h-11 rounded-xl bg-[#212E61] hover:bg-[#1A2550] text-white text-xs font-semibold cursor-pointer transition-colors shadow-sm flex items-center justify-center gap-2"
              >
                {submitting ? (
                  <span>Submitting Proof...</span>
                ) : (
                  <>
                    <CheckCircle2 size={16} />
                    <span>Submit Payment Proof</span>
                  </>
                )}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
