import React, { useState, useEffect, useMemo } from "react";
import { db } from "../../lib/firebase";
import { getAuthenticatedHeaders } from "../../lib/rbac";
import {
  collection,
  onSnapshot,
  doc,
  setDoc,
  updateDoc,
  getDoc,
} from "firebase/firestore";
import { Button } from "../../components/ui/Button";
import {
  CheckCircle2,
  ShieldCheck,
  AlertTriangle,
  Plus,
  Lock,
  FileSpreadsheet,
  Printer,
  FileText,
  Scale,
  Ban,
  Clock,
  Copy,
  X,
  Building2,
  ClipboardCheck,
} from "lucide-react";
import { cn } from "../../lib/utils";
import { logAudit } from "../../lib/audit";
import PayrollLedgerModule from "../../components/admin/PayrollLedgerModule";
import {
  BILLING_CATEGORY_META,
  BillingCategory,
  CAREGIVER_RANKS,
  CaregiverRankCode,
  DEFAULT_RATE_CARD,
  DebtRecoveryStage,
  InvoiceLineItem,
  PRE_ACTIVATION_CHECKLIST_ITEMS,
  PreActivationChecklistState,
  RateCardConfig,
  SERVICE_TIERS,
  ServiceTierId,
  SubsistenceOption,
  Tier5BlockOption,
  calcCareQuote,
  formatNaira,
  isRankEligibleForTier5Surge,
  normalizeRateCardConfig,
} from "../../lib/vacsTypes";

export type FinanceTab = "INVOICES" | "LEDGER" | "PROOFS" | "PAYOUTS" | "AGREEMENTS" | "GATEWAYS";

interface FinancialManagerProps {
  isSuper?: boolean;
  viewerRole?: "SUPERADMIN" | "COORDINATOR" | "RN" | "HR";
  adminEmail: string;
  branchId: string;
  initialTab?: FinanceTab;
}

const RECOVERY_STAGE_LABELS: Record<DebtRecoveryStage, string> = {
  NONE: "No Recovery Action",
  INFORMAL_7_DAY: "7-Day Informal Resolution",
  FORMAL_DEMAND: "Formal Demand Notice Sent",
  LEGAL_IMO_STATE: "Legal Recovery (Imo State Courts)",
};

const EMPTY_CHECKLIST: PreActivationChecklistState = {
  addressAndLandmarksConfirmed: false,
  soloMoveInDateConfirmed: false,
  preferredHospitalConfirmed: false,
  personalNurseAndDieticianConfirmed: false,
  spareKeyOrPasscodeHandedOver: false,
  initialStandbyRetainerPaid: false,
};

export default function FinancialManager({
  isSuper = false,
  viewerRole,
  adminEmail = "",
  branchId = "owerri",
  initialTab = "INVOICES",
}: FinancialManagerProps) {
  const effectiveViewerRole = viewerRole || (isSuper ? "SUPERADMIN" : "COORDINATOR");
  const isHrOfficer = effectiveViewerRole === "HR";
  const isGlobalFinance = isSuper || isHrOfficer;
  const canUseBillingCalculator = isSuper || isHrOfficer;
  const actorRoleHeader = isSuper ? "SUPERADMIN" : isHrOfficer ? "HR" : "ADMIN";
  const [invoices, setInvoices] = useState<any[]>([]);
  const [proofs, setProofs] = useState<any[]>([]);
  const [previewProofImage, setPreviewProofImage] = useState<{
    src: string;
    reference: string;
    payerName: string;
  } | null>(null);
  const [payouts, setPayouts] = useState<any[]>([]);
  const [agreements, setAgreements] = useState<any[]>([]);
  const [clients, setClients] = useState<any[]>([]);
  const [enrollments, setEnrollments] = useState<any[]>([]);
  const [staffList, setStaffList] = useState<any[]>([]);
  const [rateCard, setRateCard] = useState<RateCardConfig>(DEFAULT_RATE_CARD);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<FinanceTab>(initialTab);
  const [toastMsg, setToastMsg] = useState<{ text: string; type: "success" | "error" } | null>(
    null
  );

  // Invoice modal / void / grace states
  const [previewInvoice, setPreviewInvoice] = useState<any | null>(null);
  const [graceModalInvoice, setGraceModalInvoice] = useState<any | null>(null);
  const [graceDays, setGraceDays] = useState<number>(3);
  const [graceReason, setGraceReason] = useState<string>(
    "Written grace window granted by Super Admin pending bank clearing"
  );

  // Create invoice form state
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [selectedClientKey, setSelectedClientKey] = useState("");
  const [billingCategory, setBillingCategory] = useState<BillingCategory>("STANDBY_RETAINER");
  const [amount, setAmount] = useState("25000");
  const [dueDate, setDueDate] = useState("Prior to Solo Living Activation / 1st of Month");
  const [itemsBreakdown, setItemsBreakdown] = useState(
    "Monthly Standby Retainer Fee (Active profile, RN/Admin readiness & 2 to 4 hr call-in dispatch)"
  );
  const [includeCalloutDepositLine, setIncludeCalloutDepositLine] = useState(true);
  const [guarantorName, setGuarantorName] = useState("");
  const [guarantorPhone, setGuarantorPhone] = useState("");
  const [guarantorRelationship, setGuarantorRelationship] = useState("");
  const [secondaryContactName, setSecondaryContactName] = useState("");
  const [secondaryContactPhone, setSecondaryContactPhone] = useState("");
  const [writtenCreditException, setWrittenCreditException] = useState(false);
  const [writtenCreditNote, setWrittenCreditNote] = useState("");
  const [formError, setFormError] = useState("");

  // 2026 Quick Quote Builder state
  const [quoteTierId, setQuoteTierId] = useState<ServiceTierId>("TIER_5");
  const [quoteRankCode, setQuoteRankCode] = useState<CaregiverRankCode>("SCA_I");
  const [quoteTier5Block, setQuoteTier5Block] = useState<Tier5BlockOption>("STANDBY_ONLY");
  const [quoteSubsistence, setQuoteSubsistence] = useState<SubsistenceOption>("HOUSEHOLD_MEALS");

  // Payout form state
  const [showPayoutForm, setShowPayoutForm] = useState(false);
  const [selectedStaffId, setSelectedStaffId] = useState("");
  const [payoutAmount, setPayoutAmount] = useState("");
  const [payoutNotes, setPayoutNotes] = useState("");

  // Agreements viewer & execution state
  const [selectedAgreementDoc, setSelectedAgreementDoc] = useState<"CARE_PLAN" | "DEBT_INDEMNITY">(
    "CARE_PLAN"
  );
  const [agreementSubjectKey, setAgreementSubjectKey] = useState("");
  const [agreementEffectiveDate, setAgreementEffectiveDate] = useState(
    new Date().toISOString().slice(0, 10)
  );
  const [agreementChecklist, setAgreementChecklist] =
    useState<PreActivationChecklistState>(EMPTY_CHECKLIST);
  const [clientSignedCheck, setClientSignedCheck] = useState(false);
  const [guarantorSignedCheck, setGuarantorSignedCheck] = useState(false);
  const [superSignedCheck, setSuperSignedCheck] = useState(false);

  // Payment & Remittance settings
  const [remittanceBankName, setRemittanceBankName] = useState("To Be Provided on Official Invoice");
  const [remittanceAccountName, setRemittanceAccountName] = useState(
    "Visiting Angels Caregivers Solutions"
  );
  const [remittanceAccountNumber, setRemittanceAccountNumber] = useState("Pending Confirmation");
  const [settlementWhatsappPhone, setSettlementWhatsappPhone] = useState("+234 806 214 6613");
  const [paystackKey, setPaystackKey] = useState("");
  const [saveSuccess, setSaveSuccess] = useState(false);

  const notify = (text: string, type: "success" | "error" = "success") => {
    setToastMsg({ text, type });
    setTimeout(() => setToastMsg(null), 5000);
  };

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  const loadSqlFinanceData = async () => {
    try {
      const headers = await getAuthenticatedHeaders(actorRoleHeader);
      const [invRes, proofRes, payRes, agrRes, enrRes, finRes] = await Promise.all([
        fetch(isGlobalFinance ? "/api/invoices" : `/api/invoices?branchId=${encodeURIComponent(branchId)}`, { headers }),
        fetch("/api/payments/proof-of-payment", { headers }),
        fetch(isGlobalFinance ? "/api/payouts" : `/api/payouts?branchId=${encodeURIComponent(branchId)}`, { headers }),
        fetch("/api/agreements", { headers }),
        fetch("/api/client-enrollments", { headers }),
        fetch("/api/finance-settings", { headers }),
      ]);
      const failedCalls: string[] = [];
      if (invRes.ok) {
        const d = await invRes.json();
        if (Array.isArray(d.invoices)) setInvoices(d.invoices);
      } else if (invRes.status !== 401 && invRes.status !== 403) {
        failedCalls.push("invoices");
      }
      if (proofRes.ok) {
        const d = await proofRes.json();
        if (Array.isArray(d.proofs)) setProofs(d.proofs);
      } else if (proofRes.status !== 401 && proofRes.status !== 403) {
        failedCalls.push("payment proofs");
      }
      if (payRes.ok) {
        const d = await payRes.json();
        if (Array.isArray(d.payouts)) setPayouts(d.payouts);
      } else if (payRes.status !== 401 && payRes.status !== 403) {
        failedCalls.push("payouts");
      }
      if (agrRes.ok) {
        const d = await agrRes.json();
        if (Array.isArray(d.agreements)) setAgreements(d.agreements);
      }
      if (enrRes.ok) {
        const d = await enrRes.json();
        if (Array.isArray(d.enrollments)) setEnrollments(d.enrollments);
      }
      if (finRes.ok) {
        const d = await finRes.json();
        if (d.settings) {
          setRemittanceBankName(d.settings.remittanceBankName || "To Be Provided on Official Invoice");
          setRemittanceAccountName(
            d.settings.remittanceAccountName || "Visiting Angels Caregivers Solutions"
          );
          setRemittanceAccountNumber(d.settings.remittanceAccountNumber || "Pending Confirmation");
          setSettlementWhatsappPhone(d.settings.settlementWhatsappPhone || "+234 806 214 6613");
          if (d.settings.paystackKey !== undefined) setPaystackKey(d.settings.paystackKey || "");
        }
      }
      setLoadError(
        failedCalls.length > 0
          ? `Could not load ${failedCalls.join(", ")}. Please try again.`
          : null
      );
    } catch (err: any) {
      setLoadError(err?.message || "Could not reach billing service.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSqlFinanceData();

    const unsubClients = onSnapshot(
      collection(db, "clients"),
      (snapshot) => {
        setClients(snapshot.docs.map((d) => ({ id: d.id, ...d.data() })));
      },
      () => {}
    );

    const unsubUsers = onSnapshot(
      collection(db, "users"),
      (snapshot) => {
        setStaffList(
          snapshot.docs
            .map((d) => ({ id: d.id, ...d.data() }))
            .filter((u: any) => u.role === "CAREGIVER" || u.role === "RN")
        );
      },
      () => {}
    );

    const unsubInvoices = onSnapshot(
      collection(db, "invoices"),
      (snapshot) => {
        const fsList = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
        if (fsList.length > 0) {
          setInvoices((prev) => {
            const map = new Map<string, any>();
            for (const item of fsList) map.set(item.id, item);
            for (const item of prev) map.set(item.id, { ...(map.get(item.id) || {}), ...item });
            return Array.from(map.values());
          });
        }
      },
      () => {}
    );

    const unsubPayouts = onSnapshot(
      collection(db, "payouts"),
      (snapshot) => {
        const fsList = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
        if (fsList.length > 0) {
          setPayouts((prev) => {
            const map = new Map<string, any>();
            for (const item of fsList) map.set(item.id, item);
            for (const item of prev) map.set(item.id, { ...(map.get(item.id) || {}), ...item });
            return Array.from(map.values());
          });
        }
        setLoading(false);
      },
      () => setLoading(false)
    );

    fetch("/api/rate-card")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.rateCard?.tiers) setRateCard(normalizeRateCardConfig(data.rateCard));
      })
      .catch(() => {});

    const unsubRateCard = onSnapshot(
      doc(db, "cms", "rate_card"),
      (snap) => {
        if (snap.exists() && snap.data()?.tiers) {
          setRateCard((prev) =>
            normalizeRateCardConfig({ ...prev, ...(snap.data() as Partial<RateCardConfig>) })
          );
        }
      },
      () => {}
    );

    getDoc(doc(db, "settings", "global"))
      .then((snap) => {
        if (snap.exists()) {
          const d: any = snap.data();
          if (d.remittanceBankName) setRemittanceBankName(d.remittanceBankName);
          if (d.remittanceAccountNumber) setRemittanceAccountNumber(d.remittanceAccountNumber);
        }
      })
      .catch(() => {});

    return () => {
      unsubClients();
      unsubUsers();
      unsubInvoices();
      unsubPayouts();
      unsubRateCard();
    };
  }, []);

  // Combined client selector from active Clients + Client Enrollments
  const combinedRecipients = useMemo(() => {
    const list: any[] = [];
    for (const c of clients) {
      if (!isGlobalFinance && c.branchId && c.branchId !== branchId) continue;
      list.push({
        key: `CLIENT:${c.id}`,
        source: "CLIENT",
        id: c.uid || c.id,
        recordId: c.id,
        name: c.fullName || c.clientName || "Client",
        phone: c.phone || c.whatsappOrEmail || "",
        address: [c.address, c.landmark].filter(Boolean).join(", ") || "On File",
        branchId: c.branchId || "owerri",
        tierLabel: c.tier || "Tier 5: On-Call / Episodic 24-Hour Live-In Care",
        guarantorName: c.contactName || "",
        guarantorPhone: c.phone || "",
        guarantorRelationship: c.contactRelationship || "Primary Contact / Guarantor",
        secondaryContactName: c.secondaryContact?.name || "",
        secondaryContactPhone: c.secondaryContact?.phone || "",
        externalContacts: c.externalContacts || {},
        accessProtocol: c.accessProtocol || {},
        preActivationChecklist: c.preActivationChecklist || EMPTY_CHECKLIST,
        moveInDate: c.moveInDate || c.startDate || "",
      });
    }
    for (const e of enrollments) {
      if (!isGlobalFinance && e.branchId && e.branchId !== branchId) continue;
      if (e.status === "REJECTED") continue;
      list.push({
        key: `ENROLL:${e.id}`,
        source: "ENROLLMENT",
        id: e.approvedClientId || e.id,
        recordId: e.id,
        name: e.clientName,
        phone: e.whatsappOrEmail ? `${e.phone} / ${e.whatsappOrEmail}` : e.phone || "",
        address: [e.address, e.landmark].filter(Boolean).join(", ") || "Pending Confirmation Prior to Activation",
        branchId: e.branchId || "owerri",
        tierLabel:
          SERVICE_TIERS.find((t) => t.id === e.serviceTier)?.name ||
          "Tier 5: On-Call / Episodic 24-Hour Live-In Care",
        serviceTier: e.serviceTier || "TIER_5",
        guarantorName: e.contactName || "",
        guarantorPhone: e.phone || "",
        guarantorRelationship: e.contactRelationship || "Primary NOK / Guarantor",
        secondaryContactName: e.secondaryContact?.name || "",
        secondaryContactPhone: e.secondaryContact?.phone || "",
        externalContacts: e.externalContacts || {},
        accessProtocol: e.accessProtocol || {},
        preActivationChecklist: e.preActivationChecklist || EMPTY_CHECKLIST,
        moveInDate: e.moveInDate || e.startDate || "",
      });
    }
    return list;
  }, [clients, enrollments, isGlobalFinance, branchId]);

  const handleSelectRecipientForInvoice = (key: string) => {
    setSelectedClientKey(key);
    const match = combinedRecipients.find((r) => r.key === key);
    if (!match) return;
    setGuarantorName(match.guarantorName || "");
    setGuarantorPhone(match.guarantorPhone || "");
    setGuarantorRelationship(match.guarantorRelationship || "");
    setSecondaryContactName(match.secondaryContactName || "");
    setSecondaryContactPhone(match.secondaryContactPhone || "");
  };

  const handleSelectAgreementSubject = (key: string) => {
    setAgreementSubjectKey(key);
    const match = combinedRecipients.find((r) => r.key === key);
    if (match) {
      setAgreementChecklist({
        ...EMPTY_CHECKLIST,
        ...(match.preActivationChecklist || {}),
      });
    } else {
      setAgreementChecklist(EMPTY_CHECKLIST);
    }
  };

  const quotePreview = calcCareQuote({
    tierId: quoteTierId,
    rankCode: quoteRankCode,
    tier5Block: quoteTier5Block,
    subsistenceOption: quoteSubsistence,
    rateCard,
  });

  const handleApplyQuoteToInvoice = () => {
    const tierDef = SERVICE_TIERS.find((t) => t.id === quoteTierId);
    const rankDef = CAREGIVER_RANKS.find((r) => r.code === quotePreview.rankCode);
    if (quoteTierId === "TIER_5" && quoteTier5Block === "STANDBY_ONLY") {
      setBillingCategory("STANDBY_RETAINER");
      setDueDate("Prior to Solo Living Activation / 1st of Month");
      setIncludeCalloutDepositLine(true);
    } else if (quoteTierId === "TIER_5") {
      setBillingCategory("ACTIVE_CARE_CRISIS");
      setDueDate("Agreed billing date (within 24 hours of care plan confirmation)");
      setIncludeCalloutDepositLine(false);
    } else {
      setBillingCategory("MONTHLY_CARE_PLAN");
      setDueDate("1st of Billing Month (Agreed Schedule)");
      setIncludeCalloutDepositLine(false);
    }

    const blockLabel =
      quoteTierId === "TIER_5"
        ? quoteTier5Block === "STANDBY_ONLY"
          ? "Monthly Standby Retainer Fee"
          : quoteTier5Block === "SURGE_3_DAY"
          ? "3-Day Minimum Call-In Respite Block"
          : quoteTier5Block === "SURGE_7_DAY"
          ? "7-Day Weekly Live-In Block"
          : "14-Day Care Block (Two 7-Day Rotations)"
        : "Monthly Home Care Plan";
    const subLabel =
      quoteTierId === "TIER_4" || (quoteTierId === "TIER_5" && quoteTier5Block !== "STANDBY_ONLY")
        ? quoteSubsistence === "FEEDING_ALLOWANCE"
          ? ` + Feeding Allowance (${formatNaira(quotePreview.feedingAllowanceNgn)})`
          : " + 3 Daily Household Meals"
        : "";

    setAmount(String(quotePreview.totalClientNgn));
    setItemsBreakdown(
      `${tierDef?.shortName || quoteTierId} · ${rankDef?.shortLabel || quotePreview.rankCode} · ${blockLabel}${subLabel}`
    );
  };

  const filteredInvoices = isGlobalFinance
    ? invoices
    : invoices.filter((inv) => (inv.branchId || "owerri") === branchId);

  const filteredPayouts = isGlobalFinance
    ? payouts
    : payouts.filter((p) => (p.branchId || "owerri") === branchId);

  const totalInvoiced = filteredInvoices
    .filter((i) => i.status !== "VOIDED")
    .reduce((sum, i) => sum + Number(i.amount || 0), 0);
  const totalPaid = filteredInvoices
    .filter((i) => i.status === "PAID")
    .reduce((sum, i) => sum + Number(i.amount || 0), 0);
  const overdueSuspendedCount = filteredInvoices.filter(
    (i) => i.status === "OVERDUE_SUSPENDED"
  ).length;

  const handleInvoiceAction = async (
    invoice: any,
    action: string,
    extraBody: Record<string, any> = {},
    successText: string
  ) => {
    try {
      const headers = await getAuthenticatedHeaders(actorRoleHeader);
      const res = await fetch(`/api/invoices/${encodeURIComponent(invoice.id)}`, {
        method: "PATCH",
        headers,
        body: JSON.stringify({
          action,
          actorRole: actorRoleHeader,
          actorEmail: adminEmail || "Admin",
          ...extraBody,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        notify(data.message || data.error || "Could not update invoice.", "error");
        return;
      }

      const updatedInv = data.invoice;
      if (updatedInv) {
        try {
          await setDoc(doc(db, "invoices", invoice.id), updatedInv, { merge: true });
        } catch {
          // ignore if offline
        }
      }
      const prevStatus = invoice.status || "UNKNOWN";
      const nextStatus = updatedInv?.status || prevStatus;
      const beforeAfter =
        action === "GRANT_GRACE_PERIOD"
          ? `status ${prevStatus} → ${nextStatus}, graceDays ${invoice.gracePeriodDays || 0} → ${extraBody.gracePeriodDays || 0}, reason: ${extraBody.reason || "N/A"}`
          : `status ${prevStatus} → ${nextStatus}, amount ${formatNaira(invoice.amount || 0)} → ${formatNaira(updatedInv?.amount ?? invoice.amount ?? 0)}`;
      await logAudit(
        adminEmail,
        `INVOICE_${action}`,
        `${action} on ${invoice.invoiceNumber || invoice.id} for ${invoice.clientName} (${beforeAfter})`,
        branchId
      );
      await loadSqlFinanceData();
      if (previewInvoice?.id === invoice.id && updatedInv) {
        setPreviewInvoice(updatedInv);
      }
      notify(successText);
    } catch (err: any) {
      notify(err?.message || "Failed to update invoice.", "error");
    }
  };

  const handleCreateInvoice = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError("");
    const recipient = combinedRecipients.find((r) => r.key === selectedClientKey);
    const amountNum = parseFloat(amount);
    if (!recipient || !Number.isFinite(amountNum) || amountNum <= 0) {
      setFormError("Please pick a Client or Enrollment and enter a valid Naira amount.");
      return;
    }

    const tierDef = SERVICE_TIERS.find((t) => t.id === quoteTierId) || SERVICE_TIERS[4];
    const lineItems: InvoiceLineItem[] = [
      {
        itemNo: 1,
        description:
          billingCategory === "STANDBY_RETAINER"
            ? "Monthly Standby Retainer Fee"
            : BILLING_CATEGORY_META[billingCategory].label,
        detail:
          itemsBreakdown ||
          "Active client profile, RN/Admin readiness & priority dispatch per VACS schedule",
        quantityLabel:
          quoteTierId === "TIER_5" && quoteTier5Block === "STANDBY_ONLY"
            ? "1 Month"
            : quotePreview.days > 0
              ? `${quotePreview.days} Days`
              : "1 Period",
        unitRateNgn: amountNum,
        amountNgn: amountNum,
      },
    ];
    if (includeCalloutDepositLine && billingCategory === "STANDBY_RETAINER") {
      lineItems.push({
        itemNo: 2,
        description: "Initial Call-In Respite Security Deposit",
        detail:
          "Optional / Applied toward a 3-day minimum visit at ₦10,500/day (only billed if you request a call-out)",
        quantityLabel: "Optional",
        unitRateNgn: rateCard.tier5.minCallOutClientNgn || 31500,
        amountNgn: 0,
        optionalNotice: "*Only billed if you request a call-out",
      });
    }

    const invoiceId = `INV-${Date.now()}`;
    const payload = {
      id: invoiceId,
      clientId: recipient.id,
      clientRecordId: recipient.recordId,
      clientName: recipient.name,
      clientPhone: recipient.phone,
      serviceLocation: recipient.address,
      servicePackage: recipient.tierLabel || tierDef.name,
      billingCategory,
      amount: amountNum,
      dueDate,
      items: itemsBreakdown || lineItems[0].description,
      lineItems,
      guarantorName: guarantorName.trim(),
      guarantorPhone: guarantorPhone.trim(),
      guarantorRelationship: guarantorRelationship.trim(),
      secondaryContactName: secondaryContactName.trim(),
      secondaryContactPhone: secondaryContactPhone.trim(),
      writtenCreditException: isSuper ? writtenCreditException : false,
      writtenCreditExceptionNote: isSuper ? writtenCreditNote.trim() : "",
      branchId: isGlobalFinance ? recipient.branchId || "owerri" : branchId,
      actorRole: actorRoleHeader,
      createdBy: adminEmail || (isHrOfficer ? "HR Manager" : "Super Admin"),
    };

    try {
      const headers = await getAuthenticatedHeaders(actorRoleHeader);
      const res = await fetch("/api/invoices", {
        method: "POST",
        headers,
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setFormError(data.message || data.error || "Could not save invoice.");
        return;
      }

      if (data.invoice) {
        try {
          await setDoc(doc(db, "invoices", invoiceId), data.invoice, { merge: true });
        } catch {
          // ignore if offline
        }
        setPreviewInvoice(data.invoice);
      }

      await logAudit(
        adminEmail,
        "FINANCE_INVOICE_CREATE",
        `Issued ${data.invoice?.invoiceNumber || invoiceId} for ${recipient.name} (${formatNaira(amountNum)})`,
        payload.branchId
      );
      await loadSqlFinanceData();
      setShowCreateForm(false);
      setWrittenCreditException(false);
      setWrittenCreditNote("");
      notify(`Official invoice ${data.invoice?.invoiceNumber || ""} created.`);
    } catch (err: any) {
      setFormError(err?.message || "Failed to create invoice.");
    }
  };

  const handleCreatePayout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedStaffId || !payoutAmount || parseFloat(payoutAmount) <= 0) {
      notify("Select a staff member and enter a valid payout amount.", "error");
      return;
    }
    const staffObj = staffList.find((s) => (s.uid || s.id) === selectedStaffId);
    const id = `PAY-${Date.now()}`;
    const payload = {
      id,
      caregiverId: staffObj?.uid || selectedStaffId,
      caregiverName: staffObj?.fullName || "Assigned Staff",
      amount: parseFloat(payoutAmount),
      notes: payoutNotes || "Caregiver shift payout",
      status: "PENDING",
      branchId: isGlobalFinance ? staffObj?.branchId || "owerri" : branchId,
      createdAt: new Date().toISOString(),
      actorRole: actorRoleHeader,
    };

    try {
      const headers = await getAuthenticatedHeaders(actorRoleHeader);
      await fetch("/api/payouts", {
        method: "POST",
        headers,
        body: JSON.stringify(payload),
      });
      try {
        await setDoc(doc(db, "payouts", id), payload);
      } catch {
        // ignore if offline
      }
      await logAudit(
        adminEmail,
        "FINANCE_PAYOUT_CREATED",
        `Queued payout of ${formatNaira(payload.amount)} for ${payload.caregiverName}`,
        branchId
      );
      setSelectedStaffId("");
      setPayoutAmount("");
      setPayoutNotes("");
      setShowPayoutForm(false);
      await loadSqlFinanceData();
      notify("Staff payout added to queue.");
    } catch {
      notify("Failed to create staff payout.", "error");
    }
  };

  const handleCompletePayout = async (payoutId: string) => {
    try {
      const headers = await getAuthenticatedHeaders(actorRoleHeader);
      await fetch(`/api/payouts/${encodeURIComponent(payoutId)}`, {
        method: "PATCH",
        headers,
        body: JSON.stringify({ actorRole: actorRoleHeader, approvedBy: adminEmail }),
      });
      try {
        await updateDoc(doc(db, "payouts", payoutId), {
          status: "COMPLETED",
          completedAt: new Date().toISOString(),
          approvedBy: adminEmail || "ADMIN",
        });
      } catch {
        // ignore if SQLite-only
      }
      await logAudit(adminEmail, "FINANCE_PAYOUT_COMPLETED", `Completed payout ${payoutId}`, branchId);
      await loadSqlFinanceData();
      notify("Staff payout marked as completed.");
    } catch {
      notify("Could not update payout status.", "error");
    }
  };

  const handleVerifyManualProof = async (proof: any) => {
    try {
      const headers = await getAuthenticatedHeaders(actorRoleHeader);
      const res = await fetch(`/api/payments/proof-of-payment/${encodeURIComponent(proof.id)}/verify`, {
        method: "POST",
        headers,
        body: JSON.stringify({
          actorRole: actorRoleHeader,
          actorName: adminEmail || (isSuper ? "Super Admin" : isHrOfficer ? "HR Manager" : "Branch Coordinator"),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        notify(data.message || data.error || "Could not verify payment proof.", "error");
        return;
      }
      await logAudit(
        adminEmail,
        "MANUAL_PAYMENT_PROOF_VERIFIED",
        `Verified UBA 1032081414 proof ${proof.reference} (${formatNaira(proof.amount_ngn)}) for ${proof.payer_name} — status ${proof.status || "PENDING_REVIEW"} → VERIFIED, target ${proof.target_type || "PAYMENT"}:${proof.target_id || proof.reference}`,
        branchId
      );
      await loadSqlFinanceData();
      notify(`Payment ${proof.reference} verified and access unlocked.`);
    } catch {
      notify("Failed to verify payment proof.", "error");
    }
  };

  const handleRejectManualProof = async (proof: any) => {
    try {
      const headers = await getAuthenticatedHeaders(actorRoleHeader);
      const res = await fetch(`/api/payments/proof-of-payment/${encodeURIComponent(proof.id)}/reject`, {
        method: "POST",
        headers,
        body: JSON.stringify({
          actorRole: actorRoleHeader,
          reason: "Transfer credit could not be confirmed yet. Please check your receipt and try again.",
        }),
      });
      if (!res.ok) {
        notify("Could not reject payment proof.", "error");
        return;
      }
      await logAudit(
        adminEmail,
        "MANUAL_PAYMENT_PROOF_REJECTED",
        `Rejected UBA 1032081414 proof ${proof.reference} (${formatNaira(proof.amount_ngn)}) from ${proof.payer_name} — status ${proof.status || "PENDING_REVIEW"} → REJECTED`,
        branchId
      );
      await loadSqlFinanceData();
      notify(`Payment proof ${proof.reference} marked as rejected.`);
    } catch {
      notify("Failed to reject payment proof.", "error");
    }
  };

  const handleSaveAgreementRecord = async () => {
    const match = combinedRecipients.find((r) => r.key === agreementSubjectKey);
    const id = `AGR-${match ? match.recordId : Date.now()}-${selectedAgreementDoc}`;
    const payload = {
      id,
      clientId: match?.id || "",
      enrollmentId: match?.source === "ENROLLMENT" ? match.recordId : "",
      clientName: match?.name || "[Template Client Record]",
      clientPhone: match?.phone || "",
      serviceAddress: match?.address || "Pending Confirmation Prior to Activation",
      serviceTier: match?.serviceTier || "TIER_5",
      agreementType:
        selectedAgreementDoc === "CARE_PLAN"
          ? "EPISODIC_CARE_PLAN_RETAINER"
          : "MASTER_PAYMENT_ENFORCEMENT_INDEMNITY",
      effectiveDate: agreementEffectiveDate,
      guarantorName: match?.guarantorName || "",
      guarantorPhone: match?.guarantorPhone || "",
      guarantorRelationship: match?.guarantorRelationship || "",
      secondaryContactName: match?.secondaryContactName || "",
      secondaryContactPhone: match?.secondaryContactPhone || "",
      personalNurseName: match?.externalContacts?.personalNurseName || "",
      personalNursePhone: match?.externalContacts?.personalNursePhone || "",
      dieticianName: match?.externalContacts?.dieticianName || "",
      preferredHospital:
        match?.externalContacts?.preferredHospital ||
        match?.externalContacts?.preferredHospitalName ||
        "",
      hospitalPhone:
        match?.externalContacts?.hospitalPhone ||
        match?.externalContacts?.preferredHospitalPhone ||
        "",
      spareKeyProtocol: match?.accessProtocol?.method || "",
      preActivationChecklist: agreementChecklist,
      clientSigned: clientSignedCheck,
      guarantorSigned: guarantorSignedCheck,
      superAdminSigned: isSuper ? superSignedCheck : false,
      superAdminSignedBy: isSuper ? adminEmail || "Super Admin" : undefined,
      actorRole: actorRoleHeader,
    };

    try {
      const headers = await getAuthenticatedHeaders(actorRoleHeader);
      const res = await fetch("/api/agreements", {
        method: "POST",
        headers,
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        notify(data.error || "Could not save agreement record.", "error");
        return;
      }
      if (data.agreement) {
        try {
          await setDoc(doc(db, "client_agreements", id), data.agreement, { merge: true });
        } catch {
          // ignore if offline
        }
      }
      await loadSqlFinanceData();
      notify("Agreement checklist & execution status saved.");
    } catch {
      notify("Could not save agreement record.", "error");
    }
  };

  const handleExportLedger = () => {
    if (!isSuper) {
      notify("Only Super Admin can export the full financial ledger.", "error");
      return;
    }
    logAudit(adminEmail, "DATA_LEDGER_EXPORT", "Exported system-wide billing ledger CSV.", branchId);

    const rows = [
      ["Invoice Number", "Client", "Category", "Amount (NGN)", "Branch", "Status", "Due Date"],
    ];
    filteredInvoices.forEach((i) => {
      rows.push([
        i.invoiceNumber || i.id,
        `"${String(i.clientName || "").replace(/"/g, '""')}"`,
        i.billingCategory || "STANDBY_RETAINER",
        String(i.amount || 0),
        i.branchId || "owerri",
        i.status || "PENDING",
        `"${String(i.dueDate || "").replace(/"/g, '""')}"`,
      ]);
    });
    const csvContent = "data:text/csv;charset=utf-8," + rows.map((r) => r.join(",")).join("\n");
    const link = document.createElement("a");
    link.setAttribute("href", encodeURI(csvContent));
    link.setAttribute("download", `VACS_Billing_Ledger_${Date.now()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleUpdateSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isSuper) return;
    try {
      const headers = await getAuthenticatedHeaders("SUPERADMIN");
      const res = await fetch("/api/finance-settings", {
        method: "POST",
        headers,
        body: JSON.stringify({
          actorRole: "SUPERADMIN",
          updatedBy: adminEmail,
          remittanceBankName,
          remittanceAccountName,
          remittanceAccountNumber,
          settlementWhatsappPhone,
          paystackKey,
        }),
      });
      if (!res.ok) throw new Error("Settings save failed");
      try {
        await setDoc(
          doc(db, "settings", "global"),
          {
            remittanceBankName,
            remittanceAccountName,
            remittanceAccountNumber,
            settlementWhatsappPhone,
            paystackKey,
            updatedAt: new Date().toISOString(),
            updatedBy: adminEmail,
          },
          { merge: true }
        );
      } catch {
        // ignore offline fs
      }
      await logAudit(adminEmail, "GATEWAY_CONFIG_CHANGE", "Updated remittance bank & gateway settings.", branchId);
      setSaveSuccess(true);
      setTimeout(() => setSaveSuccess(false), 3500);
      notify("Payment & bank remittance settings saved.");
    } catch {
      notify("Failed to save payment settings.", "error");
    }
  };

  const activeSubject = combinedRecipients.find((r) => r.key === agreementSubjectKey);

  return (
    <div className="space-y-6 font-sans text-[#1E293B]">
      {loadError && (
        <div className="p-4 rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-[#991B1B] text-xs sm:text-sm font-semibold flex flex-wrap items-center justify-between gap-3">
          <span>{loadError}</span>
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              setLoadError(null);
              loadSqlFinanceData();
            }}
            className="h-9 px-3 rounded-lg text-xs border-[#FECACA] bg-white text-[#991B1B]"
          >
            Retry
          </Button>
        </div>
      )}
      {/* Page Title */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl sm:text-[28px] font-bold text-[#1E293B] tracking-tight">
            Client Invoicing, Debt Protection &amp; Agreements
          </h2>
          <p className="text-sm font-medium text-[#667085] mt-1">
            Zero-Debt prepaid billing, 2026 Nigeria Tier 1 to 5 rate cards, safe handover enforcement, and client agreements.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {isSuper && (
            <Button
              type="button"
              variant="outline"
              onClick={handleExportLedger}
              className="h-11 px-4 rounded-xl text-xs font-semibold gap-2"
            >
              <FileSpreadsheet size={16} className="text-emerald-600" />
              Export CSV
            </Button>
          )}
          <Button
            type="button"
            onClick={() => {
              if (activeTab === "PAYOUTS") {
                setShowPayoutForm(!showPayoutForm);
              } else {
                setActiveTab("INVOICES");
                setShowCreateForm(!showCreateForm);
              }
            }}
            className="h-11 px-5 rounded-xl bg-[#212E61] hover:bg-[#1A2550] text-white text-xs font-semibold gap-2"
          >
            <Plus size={16} />
            {activeTab === "PAYOUTS" ? "New Staff Payout" : "Send New Invoice"}
          </Button>
        </div>
      </div>

      {toastMsg && (
        <div
          className={cn(
            "p-4 rounded-xl border text-sm font-semibold flex items-center justify-between gap-3",
            toastMsg.type === "error"
              ? "bg-[#FEE2E2] border-[#FECACA] text-[#991B1B]"
              : "bg-[#D1FAE5] border-[#A7F3D0] text-[#065F46]"
          )}
        >
          <span>{toastMsg.text}</span>
          <button
            type="button"
            onClick={() => setToastMsg(null)}
            className="text-xs font-bold cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-[#212E61] text-white rounded-2xl p-5 space-y-1.5">
          <p className="text-xs font-semibold uppercase tracking-wider text-teal-100">
            {isGlobalFinance ? "Total Billed (Active)" : `Branch Billed (${branchId.toUpperCase()})`}
          </p>
          <p className="text-2xl sm:text-3xl font-bold tabular-nums">{formatNaira(totalInvoiced)}</p>
          <p className="text-xs text-teal-100">VAT: ₦0.00 (Non-Medical Care)</p>
        </div>

        <div className="bg-white border border-[#E2E8F0] rounded-2xl p-5 space-y-1.5">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#475569]">
            Collected Paid
          </p>
          <p className="text-2xl sm:text-3xl font-bold text-[#065F46] tabular-nums">
            {formatNaira(totalPaid)}
          </p>
          <p className="text-xs text-[#475569]">Cleared advance settlements</p>
        </div>

        <div className="bg-white border border-[#E2E8F0] rounded-2xl p-5 space-y-1.5">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#475569]">
            Unpaid Balance
          </p>
          <p className="text-2xl sm:text-3xl font-bold text-[#1E293B] tabular-nums">
            {formatNaira(Math.max(0, totalInvoiced - totalPaid))}
          </p>
          <p className="text-xs text-[#475569]">
            {overdueSuspendedCount > 0
              ? `${overdueSuspendedCount} suspended with +5% surcharge`
              : "Active balances due within 24 hours"}
          </p>
        </div>

        <div className="bg-[#FEF3C7]/40 border border-[#FDE68A] rounded-2xl p-5 space-y-1.5">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#92400E]">
            Zero-Debt Operating Policy
          </p>
          <p className="text-sm font-bold text-[#1E293B]">
            100% Prepaid · Max {rateCard.billingPolicy?.maxGraceCalendarDays || 3}-Day Written Grace
          </p>
          <p className="text-xs text-[#475569]">
            No open credit unless approved in writing by Super Admin.
          </p>
        </div>
      </div>

      {/* Main Card with Tabs */}
      <div className="bg-white border border-[#E2E8F0] rounded-2xl overflow-hidden shadow-sm">
        <div className="flex flex-wrap gap-2 p-3 border-b border-[#E2E8F0] bg-[#F8FAFC]">
          {(
            [
              { id: "INVOICES", label: "Client Invoicing" },
              { id: "LEDGER", label: "Accounting Ledger" },
              {
                id: "PROOFS",
                label: `Bank Proofs (${proofs.filter((p) => p.status === "PENDING_REVIEW").length})`,
              },
              { id: "PAYOUTS", label: "Staff Payouts" },
              { id: "AGREEMENTS", label: "Agreements & Indemnity" },
              { id: "GATEWAYS", label: isSuper ? "Payment Settings" : "Bank Details" },
            ] as { id: FinanceTab; label: string }[]
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className={cn(
                "px-4 py-2.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer min-h-[44px] flex items-center gap-2 whitespace-nowrap shrink-0",
                activeTab === t.id
                  ? "bg-[#212E61] text-white"
                  : "text-[#475569] hover:text-[#1E293B] hover:bg-white"
              )}
            >
              {t.id === "GATEWAYS" && !isSuper && <Lock size={13} />}
              {t.label}
            </button>
          ))}
        </div>

        {/* Create Payout Panel */}
        {showPayoutForm && activeTab === "PAYOUTS" && (
          <div className="p-6 border-b border-[#E2E8F0] bg-[#F8FAFC] space-y-4">
            <h3 className="text-base font-bold text-[#1E293B]">Queue New Staff Payout</h3>
            <form onSubmit={handleCreatePayout} className="grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
              <div>
                <label className="block text-xs font-semibold text-[#475569] mb-1.5">
                  Staff Member
                </label>
                <select
                  value={selectedStaffId}
                  onChange={(e) => setSelectedStaffId(e.target.value)}
                  className="w-full h-11 bg-white border border-[#E2E8F0] rounded-xl px-3.5 text-sm font-medium"
                  required
                >
                  <option value="">Choose caregiver or RN...</option>
                  {staffList.map((s) => (
                    <option key={s.id} value={s.uid || s.id}>
                      {s.fullName} ({s.role})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#475569] mb-1.5">
                  Payout Amount (₦ NGN)
                </label>
                <input
                  type="number"
                  value={payoutAmount}
                  onChange={(e) => setPayoutAmount(e.target.value)}
                  placeholder="e.g. 65000"
                  className="w-full h-11 bg-white border border-[#E2E8F0] rounded-xl px-3.5 text-sm font-medium tabular-nums"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#475569] mb-1.5">
                  Payroll Note
                </label>
                <input
                  type="text"
                  value={payoutNotes}
                  onChange={(e) => setPayoutNotes(e.target.value)}
                  placeholder="e.g. 7-Day Live-In Surge Caregiver Share (₦45,500)"
                  className="w-full h-11 bg-white border border-[#E2E8F0] rounded-xl px-3.5 text-sm font-medium"
                />
              </div>
              <div className="md:col-span-3 flex justify-end gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setShowPayoutForm(false)}
                  className="h-10 px-4 rounded-xl text-xs font-semibold"
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  className="h-10 px-5 rounded-xl bg-[#212E61] text-white text-xs font-semibold"
                >
                  Add to Payout Queue
                </Button>
              </div>
            </form>
          </div>
        )}

        {/* Create Official Invoice Panel */}
        {showCreateForm && activeTab === "INVOICES" && (
          <div className="p-6 border-b border-[#E2E8F0] bg-[#F8FAFC] space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-bold text-[#1E293B]">
                  Create Official Invoice (VACS-INV-2026-XXX)
                </h3>
                <p className="text-xs text-[#475569]">
                  Matches the 2026 Nigeria Rate Card and Payment Enforcement rules.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowCreateForm(false)}
                className="p-2 rounded-lg text-[#475569] hover:text-[#1E293B] cursor-pointer"
                aria-label="Close form"
              >
                <X size={18} />
              </button>
            </div>

            {/* 2026 Quick Quote Builder — Strictly Restricted to Super Admin & HR Finance */}
            {canUseBillingCalculator ? (
              <div className="p-5 rounded-2xl bg-white border border-[#E2E8F0] space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-[#212E61]">
                    Step 1: Calculate Cost From 2026 Nigeria Rate Card
                  </span>
                  <Button
                    type="button"
                    onClick={handleApplyQuoteToInvoice}
                    className="h-10 px-4 rounded-xl bg-[#212E61] hover:bg-[#1A2550] text-white text-xs font-semibold"
                  >
                    Use Quote ({formatNaira(quotePreview.totalClientNgn)})
                  </Button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-[#475569] mb-1">Care Tier</label>
                    <select
                      value={quoteTierId}
                      onChange={(e) => {
                        const nextTier = e.target.value as ServiceTierId;
                        setQuoteTierId(nextTier);
                        if (nextTier === "TIER_5" && !isRankEligibleForTier5Surge(quoteRankCode)) {
                          setQuoteRankCode("HCA");
                        }
                      }}
                      className="w-full h-11 px-3 rounded-xl border border-[#E2E8F0] text-xs font-semibold"
                    >
                      {SERVICE_TIERS.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#475569] mb-1">
                      Caregiver Rank
                    </label>
                    <select
                      value={quoteRankCode}
                      onChange={(e) => setQuoteRankCode(e.target.value as CaregiverRankCode)}
                      className="w-full h-11 px-3 rounded-xl border border-[#E2E8F0] text-xs font-semibold"
                    >
                      {CAREGIVER_RANKS.map((r) => {
                        const disabled = quoteTierId === "TIER_5" && !r.tier5SurgeEligible;
                        return (
                          <option key={r.code} value={r.code} disabled={disabled}>
                            {r.shortLabel} ({r.multiplier.toFixed(2)}x)
                            {disabled ? " (Not Tier 5)" : ""}
                          </option>
                        );
                      })}
                    </select>
                  </div>

                  {quoteTierId === "TIER_5" && (
                    <div>
                      <label className="block text-xs font-semibold text-[#475569] mb-1">
                        Tier 5 Option
                      </label>
                      <select
                        value={quoteTier5Block}
                        onChange={(e) => setQuoteTier5Block(e.target.value as Tier5BlockOption)}
                        className="w-full h-11 px-3 rounded-xl border border-[#E2E8F0] text-xs font-semibold"
                      >
                        <option value="STANDBY_ONLY">Monthly Standby (₦25,000)</option>
                        <option value="SURGE_3_DAY">3-Day Min Surge (₦31,500)</option>
                        <option value="SURGE_7_DAY">7-Day Weekly Block (₦70,000)</option>
                        <option value="SURGE_14_DAY">14-Day Care Block (₦140,000)</option>
                      </select>
                    </div>
                  )}

                  {(quoteTierId === "TIER_4" ||
                    (quoteTierId === "TIER_5" && quoteTier5Block !== "STANDBY_ONLY")) && (
                    <div>
                      <label className="block text-xs font-semibold text-[#475569] mb-1">
                        Caregiver Meals
                      </label>
                      <select
                        value={quoteSubsistence}
                        onChange={(e) => setQuoteSubsistence(e.target.value as SubsistenceOption)}
                        className="w-full h-11 px-3 rounded-xl border border-[#E2E8F0] text-xs font-semibold"
                      >
                        <option value="HOUSEHOLD_MEALS">3 Daily Household Meals (₦0)</option>
                        <option value="FEEDING_ALLOWANCE">₦2,500/day Feeding Allowance</option>
                      </select>
                    </div>
                  )}
                </div>

                {isSuper && (
                  <div className="p-3.5 rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs tabular-nums">
                    <div>
                      <p className="text-[#475569] font-semibold">Client Total</p>
                      <p className="font-bold text-[#1E293B] text-sm">
                        {formatNaira(quotePreview.totalClientNgn)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[#475569] font-semibold">Caregiver Pay</p>
                      <p className="font-bold text-[#212E61] text-sm">
                        {formatNaira(quotePreview.caregiverPayoutNgn)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[#475569] font-semibold">RN Oversight Share</p>
                      <p className="font-bold text-[#1E293B] text-sm">
                        {formatNaira(quotePreview.rnOversightAllocationNgn || 0)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[#475569] font-semibold">VACS Margin</p>
                      <p className="font-bold text-[#065F46] text-sm">
                        {formatNaira(quotePreview.vacsMarginNgn)} ({quotePreview.marginPct.toFixed(1)}%)
                      </p>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="p-4 rounded-xl bg-[#FEF3C7]/60 border border-[#FDE68A] flex items-center gap-3 text-xs text-[#92400E] font-semibold">
                <Lock size={16} className="shrink-0" />
                <span>
                  Billing rate calculation is restricted exclusively to Super Admin and RN Supervisor portals. Enter the approved invoice amount below.
                </span>
              </div>
            )}

            <form onSubmit={handleCreateInvoice} className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#475569] mb-1.5">
                    Client or Enrollment *
                  </label>
                  <select
                    value={selectedClientKey}
                    onChange={(e) => handleSelectRecipientForInvoice(e.target.value)}
                    className="w-full h-11 bg-white border border-[#E2E8F0] rounded-xl px-3.5 text-sm font-medium"
                    required
                  >
                    <option value="">Choose client or request...</option>
                    {combinedRecipients.map((r) => (
                      <option key={r.key} value={r.key}>
                        {r.name} ({r.source === "ENROLLMENT" ? "Request" : "Client"})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#475569] mb-1.5">
                    Billing Category *
                  </label>
                  <select
                    value={billingCategory}
                    onChange={(e) => {
                      const next = e.target.value as BillingCategory;
                      setBillingCategory(next);
                      setDueDate(BILLING_CATEGORY_META[next].dueTiming);
                    }}
                    className="w-full h-11 bg-white border border-[#E2E8F0] rounded-xl px-3.5 text-sm font-medium"
                  >
                    {(Object.keys(BILLING_CATEGORY_META) as BillingCategory[]).map((cat) => (
                      <option key={cat} value={cat}>
                        {BILLING_CATEGORY_META[cat].label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#475569] mb-1.5">
                    Amount Due Now (₦ NGN) *
                  </label>
                  <input
                    type="number"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    placeholder="25000"
                    className="w-full h-11 bg-white border border-[#E2E8F0] rounded-xl px-3.5 text-sm font-bold tabular-nums"
                    required
                  />
                </div>
              </div>

              <div className="p-3 rounded-xl bg-white border border-[#E2E8F0] text-xs text-[#475569]">
                <strong className="text-[#1E293B]">Rule for {BILLING_CATEGORY_META[billingCategory].label}:</strong>{" "}
                {BILLING_CATEGORY_META[billingCategory].dueTiming} ·{" "}
                <span className="text-[#92400E] font-semibold">
                  {BILLING_CATEGORY_META[billingCategory].enforcementRule}
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#475569] mb-1.5">
                    Payment Due Date / Timing
                  </label>
                  <input
                    type="text"
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                    className="w-full h-11 bg-white border border-[#E2E8F0] rounded-xl px-3.5 text-sm font-medium"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#475569] mb-1.5">
                    Charge Description
                  </label>
                  <input
                    type="text"
                    value={itemsBreakdown}
                    onChange={(e) => setItemsBreakdown(e.target.value)}
                    className="w-full h-11 bg-white border border-[#E2E8F0] rounded-xl px-3.5 text-sm font-medium"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#475569] mb-1">
                    Primary Contact / Guarantor
                  </label>
                  <input
                    type="text"
                    value={guarantorName}
                    onChange={(e) => setGuarantorName(e.target.value)}
                    placeholder="Guarantor Name"
                    className="w-full h-10 bg-white border border-[#E2E8F0] rounded-xl px-3 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#475569] mb-1">
                    Guarantor Phone
                  </label>
                  <input
                    type="text"
                    value={guarantorPhone}
                    onChange={(e) => setGuarantorPhone(e.target.value)}
                    placeholder="+234..."
                    className="w-full h-10 bg-white border border-[#E2E8F0] rounded-xl px-3 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#475569] mb-1">
                    Secondary Emergency Contact
                  </label>
                  <input
                    type="text"
                    value={secondaryContactName}
                    onChange={(e) => setSecondaryContactName(e.target.value)}
                    placeholder="Secondary NOK Name"
                    className="w-full h-10 bg-white border border-[#E2E8F0] rounded-xl px-3 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#475569] mb-1">
                    Secondary NOK Phone
                  </label>
                  <input
                    type="text"
                    value={secondaryContactPhone}
                    onChange={(e) => setSecondaryContactPhone(e.target.value)}
                    placeholder="+234..."
                    className="w-full h-10 bg-white border border-[#E2E8F0] rounded-xl px-3 text-sm"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-6">
                {billingCategory === "STANDBY_RETAINER" && (
                  <label className="flex items-center gap-2 text-xs font-semibold text-[#1E293B] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={includeCalloutDepositLine}
                      onChange={(e) => setIncludeCalloutDepositLine(e.target.checked)}
                      className="w-4 h-4 accent-[#212E61]"
                    />
                    Include optional ₦31,500 Call-In Respite line (₦0.00* unless you request a call-out)
                  </label>
                )}

                {isSuper && (
                  <label className="flex items-center gap-2 text-xs font-semibold text-[#92400E] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={writtenCreditException}
                      onChange={(e) => setWrittenCreditException(e.target.checked)}
                      className="w-4 h-4 accent-[#212E61]"
                    />
                    Super Admin Written Credit Exception (overrides prepaid lock)
                  </label>
                )}
              </div>

              {isSuper && writtenCreditException && (
                <input
                  type="text"
                  value={writtenCreditNote}
                  onChange={(e) => setWrittenCreditNote(e.target.value)}
                  placeholder="Enter reason for written credit exception (required for audit log)"
                  className="w-full h-10 bg-white border border-[#FDE68A] rounded-xl px-3.5 text-sm"
                />
              )}

              {formError && <p className="text-xs font-bold text-[#991B1B]">{formError}</p>}

              <div className="flex justify-end gap-3 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setShowCreateForm(false)}
                  className="h-11 px-5 rounded-xl text-xs font-semibold"
                >
                  Discard
                </Button>
                <Button
                  type="submit"
                  className="h-11 px-6 rounded-xl bg-[#212E61] hover:bg-[#1A2550] text-white text-xs font-semibold"
                >
                  Issue Official Invoice
                </Button>
              </div>
            </form>
          </div>
        )}

        {/* TAB 1: CLIENT INVOICES */}
        {activeTab === "INVOICES" && (
          <div className="p-5 sm:p-6">
            {loading ? (
              <div className="py-16 text-center text-sm font-medium text-[#475569]">
                Loading billing records...
              </div>
            ) : filteredInvoices.length === 0 ? (
              <div className="py-16 text-center space-y-3">
                <p className="text-sm font-semibold text-[#475569]">
                  No invoices have been issued for this hub yet.
                </p>
                <Button
                  type="button"
                  onClick={() => setShowCreateForm(true)}
                  className="h-10 px-5 rounded-xl bg-[#212E61] text-white text-xs font-semibold"
                >
                  Send First Official Invoice
                </Button>
              </div>
            ) : (
              <div className="space-y-4">
                {filteredInvoices.map((inv) => {
                  const catMeta =
                    BILLING_CATEGORY_META[inv.billingCategory as BillingCategory] ||
                    BILLING_CATEGORY_META.STANDBY_RETAINER;
                  const recoveryStage = (inv.recoveryStage || "NONE") as DebtRecoveryStage;

                  return (
                    <div
                      key={inv.id}
                      className="border border-[#E2E8F0] rounded-2xl p-4 sm:p-5 bg-white space-y-4 hover:border-[#CBD5E1] transition-colors"
                    >
                      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                        <div className="space-y-1.5 min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-xs font-bold px-2.5 py-1 rounded-md bg-[#F8FAFC] border border-[#E2E8F0] text-[#212E61]">
                              {inv.invoiceNumber || inv.id}
                            </span>
                            <h4 className="text-base font-bold text-[#1E293B]">
                              {inv.clientName || "Client"}
                            </h4>
                            <span className="px-2.5 py-0.5 rounded-md bg-[#E0F2FE] text-[#212E61] text-xs font-semibold">
                              {catMeta.label}
                            </span>
                            <span
                              className={cn(
                                "px-2.5 py-0.5 rounded-md border text-xs font-semibold",
                                inv.status === "PAID"
                                  ? "bg-[#D1FAE5] border-[#A7F3D0] text-[#065F46]"
                                  : inv.status === "VOIDED"
                                  ? "bg-slate-100 border-slate-200 text-slate-500 line-through"
                                  : inv.status === "GRACE_PERIOD"
                                  ? "bg-[#FEF3C7] border-[#FDE68A] text-[#92400E]"
                                  : inv.status === "OVERDUE_SUSPENDED"
                                  ? "bg-[#FEE2E2] border-[#FECACA] text-[#991B1B]"
                                  : "bg-[#FEF3C7] border-[#FDE68A] text-[#92400E]"
                              )}
                            >
                              {inv.status === "GRACE_PERIOD"
                                ? `GRACE (${inv.gracePeriodDays || 3} Days Written)`
                                : inv.status === "OVERDUE_SUSPENDED"
                                ? `SUSPENDED (+${inv.lateSurchargePct || 5}% Fee)`
                                : inv.status}
                            </span>
                            {inv.errandAllowancePaused && (
                              <span className="px-2.5 py-0.5 rounded-md bg-[#FEE2E2] text-[#991B1B] text-xs font-semibold">
                                Errands &amp; Feeding Paused
                              </span>
                            )}
                            {inv.writtenCreditException && (
                              <span className="px-2.5 py-0.5 rounded-md bg-[#F3E8FF] text-[#6B21A8] text-xs font-semibold">
                                Super Admin Credit Exception
                              </span>
                            )}
                          </div>

                          <p className="text-xs sm:text-sm text-[#475569]">
                            {inv.items} · Due:{" "}
                            <span className="font-semibold text-[#1E293B]">{inv.dueDate || catMeta.dueTiming}</span>
                          </p>

                          {(inv.guarantorName || inv.secondaryContactName) && (
                            <p className="text-xs text-[#475569]">
                              Co-Payer / Guarantor:{" "}
                              <span className="font-semibold text-[#1E293B]">
                                {inv.guarantorName || "None"} ({inv.guarantorPhone || "N/A"})
                              </span>
                              {inv.secondaryContactName
                                ? ` · Secondary NOK: ${inv.secondaryContactName} (${inv.secondaryContactPhone || "N/A"})`
                                : ""}
                            </p>
                          )}

                          {inv.gracePeriodGranted && inv.gracePeriodUntilIso && inv.status === "GRACE_PERIOD" && (
                            <p className="text-xs font-semibold text-[#92400E]">
                              Written Grace Ends: {inv.gracePeriodUntilIso.slice(0, 10)} · {inv.gracePeriodReason}
                            </p>
                          )}

                          {inv.safeHandoverNotifiedAt && (
                            <p className="text-xs font-semibold text-[#991B1B]">
                              Safe Handover Sent ({inv.safeHandoverNotifiedAt.slice(0, 10)}):{" "}
                              {Array.isArray(inv.safeHandoverContacts) && inv.safeHandoverContacts.length > 0
                                ? inv.safeHandoverContacts.join(" · ")
                                : "Client & Emergency Contacts notified"}
                            </p>
                          )}
                        </div>

                        <div className="flex flex-col sm:items-end gap-1 shrink-0">
                          <p className="text-xl font-bold text-[#1E293B] tabular-nums">
                            {formatNaira(inv.amount || 0)}
                          </p>
                          {inv.lateSurchargeAmount > 0 && (
                            <p className="text-xs text-[#991B1B] font-semibold tabular-nums">
                              Principal {formatNaira(inv.originalAmount)} + {formatNaira(inv.lateSurchargeAmount)} (5% fee)
                            </p>
                          )}
                          <p className="text-xs text-[#475569]">VAT: ₦0.00 · Hub: {(inv.branchId || "owerri").toUpperCase()}</p>
                        </div>
                      </div>

                      {/* Actions Row */}
                      <div className="pt-3 border-t border-[#E2E8F0] flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => setPreviewInvoice(inv)}
                            className="h-9 px-3 rounded-lg text-xs font-semibold gap-1.5"
                          >
                            <FileText size={14} /> View / Print Invoice
                          </Button>

                          {inv.status !== "PAID" && inv.status !== "VOIDED" && (
                            <Button
                              type="button"
                              size="sm"
                              onClick={() =>
                                handleInvoiceAction(
                                  inv,
                                  "MARK_PAID",
                                  {},
                                  `Payment confirmed for ${inv.invoiceNumber || inv.id}.`
                                )
                              }
                              className="h-9 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold gap-1.5"
                            >
                              <CheckCircle2 size={14} /> Mark Paid
                            </Button>
                          )}

                          {isSuper && (inv.status === "PENDING" || inv.status === "OVERDUE_SUSPENDED") && (
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => {
                                setGraceModalInvoice(inv);
                                setGraceDays(3);
                              }}
                              className="h-9 px-3 rounded-lg border-[#FDE68A] text-[#92400E] hover:bg-[#FEF3C7]/40 text-xs font-semibold gap-1.5"
                            >
                              <Clock size={14} /> 3-Day Written Grace
                            </Button>
                          )}

                          {(inv.status === "PENDING" || inv.status === "GRACE_PERIOD") && (
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() =>
                                handleInvoiceAction(
                                  inv,
                                  "APPLY_SUSPENSION",
                                  { lateSurchargePct: rateCard.billingPolicy?.monthlyLateSurchargePct || 5 },
                                  `Services suspended & Safe Handover sent for ${inv.clientName} (+5% surcharge).`
                                )
                              }
                              className="h-9 px-3 rounded-lg border-[#FECACA] text-[#991B1B] hover:bg-[#FEE2E2] text-xs font-semibold gap-1.5"
                            >
                              <Ban size={14} /> Suspend + 5% + Safe Handover
                            </Button>
                          )}

                          {inv.status !== "PAID" && inv.status !== "VOIDED" && (
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() =>
                                handleInvoiceAction(
                                  inv,
                                  "TOGGLE_ERRAND_PAUSE",
                                  {},
                                  inv.errandAllowancePaused
                                    ? "Errand & feeding allowance resumed."
                                    : "Errand & feeding allowance paused until replenished."
                                )
                              }
                              className="h-9 px-3 rounded-lg text-xs font-semibold"
                            >
                              {inv.errandAllowancePaused ? "Resume Errands" : "Pause Errands"}
                            </Button>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          {isSuper && inv.status === "OVERDUE_SUSPENDED" && (
                            <select
                              value={recoveryStage}
                              onChange={(e) =>
                                handleInvoiceAction(
                                  inv,
                                  "UPDATE_RECOVERY_STAGE",
                                  { recoveryStage: e.target.value },
                                  `Debt recovery stage updated to ${RECOVERY_STAGE_LABELS[e.target.value as DebtRecoveryStage]}.`
                                )
                              }
                              className="h-9 px-2.5 rounded-lg border border-[#FECACA] bg-[#FEF2F2] text-[#991B1B] text-xs font-semibold"
                            >
                              {(Object.keys(RECOVERY_STAGE_LABELS) as DebtRecoveryStage[]).map((st) => (
                                <option key={st} value={st}>
                                  {RECOVERY_STAGE_LABELS[st]}
                                </option>
                              ))}
                            </select>
                          )}

                          {isSuper && inv.voidRequested && (
                            <>
                              <Button
                                type="button"
                                size="sm"
                                variant="danger"
                                onClick={() =>
                                  handleInvoiceAction(inv, "APPROVE_VOID", {}, "Invoice voided permanently.")
                                }
                                className="h-9 px-3 rounded-lg text-xs font-semibold"
                              >
                                Approve Void
                              </Button>
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={() =>
                                  handleInvoiceAction(inv, "REJECT_VOID", {}, "Void request rejected.")
                                }
                                className="h-9 px-3 rounded-lg text-xs font-semibold"
                              >
                                Keep Invoice
                              </Button>
                            </>
                          )}

                          {!isSuper && !inv.voidRequested && inv.status !== "VOIDED" && (
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() =>
                                handleInvoiceAction(
                                  inv,
                                  "FLAG_VOID",
                                  { voidReason: isHrOfficer ? "Flagged by HR Manager" : "Flagged by Branch Coordinator" },
                                  "Void request sent to Super Admin."
                                )
                              }
                              className="h-9 px-3 rounded-lg text-xs font-semibold text-[#92400E]"
                            >
                              Flag Error
                            </Button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* TAB 2: MANUAL BANK PROOFS */}
        {activeTab === "PROOFS" && (
          <div className="p-5 sm:p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-bold text-[#1E293B]">
                  Manual Bank Transfer Proofs (UBA 1032081414)
                </h3>
                <p className="text-xs text-[#475569]">
                  Match the sender transfer receipt and payment reference below to approve tuition or client invoices.
                </p>
              </div>
              <Button
                type="button"
                variant="outline"
                onClick={loadSqlFinanceData}
                className="h-10 px-4 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0"
              >
                Refresh Queue
              </Button>
            </div>

            {proofs.length === 0 ? (
              <div className="p-10 text-center bg-[#F8FAFC] border border-[#E2E8F0] rounded-2xl text-sm text-[#475569]">
                No manual bank transfer proofs have been submitted yet.
              </div>
            ) : (
              <div className="divide-y divide-[#E2E8F0] border border-[#E2E8F0] rounded-2xl overflow-hidden bg-white">
                {proofs.map((proof) => (
                  <div
                    key={proof.id}
                    className="p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-[#F8FAFC] transition-colors"
                  >
                    <div className="space-y-1.5 min-w-0">
                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-semibold">
                        <span className="font-mono font-bold text-[#212E61]">
                          {proof.reference}
                        </span>
                        <span aria-hidden="true">&middot;</span>
                        <span className="text-[#475569]">
                          {proof.target_type === "TUITION" ? "Academy Fee" : "Care Invoice"}
                        </span>
                        <span aria-hidden="true">&middot;</span>
                        <span
                          className={cn(
                            "font-bold",
                            proof.status === "VERIFIED"
                              ? "text-[#065F46]"
                              : proof.status === "REJECTED"
                                ? "text-[#991B1B]"
                                : "text-[#92400E]"
                          )}
                        >
                          {proof.status === "PENDING_REVIEW"
                            ? "Waiting Review"
                            : proof.status === "VERIFIED"
                              ? "Approved"
                              : "Rejected"}
                        </span>
                      </div>

                      <p className="text-sm font-bold text-[#1E293B]">
                        {proof.payer_name}{" "}
                        <span className="font-normal text-[#475569]">
                          ({proof.payer_phone || proof.payer_email || "No phone"})
                        </span>
                      </p>

                      <p className="text-xs text-[#475569]">
                        From: <strong className="text-[#1E293B]">{proof.sender_bank_name || "Bank Transfer"}</strong>{" "}
                        ({proof.sender_account_name || proof.payer_name}) &middot; Sent{" "}
                        {String(proof.created_at_iso || "").slice(0, 16).replace("T", " ")}
                      </p>
                      {proof.notes && (
                        <p className="text-xs text-[#667085]">Note: {proof.notes}</p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-3 shrink-0">
                      <span className="text-base font-extrabold text-[#065F46] tabular-nums mr-1">
                        {formatNaira(proof.amount_ngn)}
                      </span>

                      {proof.proof_image_data && (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() =>
                            setPreviewProofImage({
                              src: proof.proof_image_data,
                              reference: proof.reference,
                              payerName: proof.payer_name,
                            })
                          }
                          className="h-10 px-3 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0"
                        >
                          View Receipt
                        </Button>
                      )}

                      {proof.status === "PENDING_REVIEW" && (
                        <>
                          <Button
                            type="button"
                            size="sm"
                            onClick={() => handleVerifyManualProof(proof)}
                            className="h-10 px-4 rounded-xl bg-[#065F46] hover:bg-[#047857] text-white text-xs font-semibold gap-1.5 whitespace-nowrap shrink-0"
                          >
                            <CheckCircle2 size={14} />
                            <span>Approve &amp; Unlock</span>
                          </Button>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => handleRejectManualProof(proof)}
                            className="h-10 px-3.5 rounded-xl border-[#FECACA] text-[#991B1B] hover:bg-[#FEF2F2] text-xs font-semibold whitespace-nowrap shrink-0"
                          >
                            Reject
                          </Button>
                        </>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* TAB 3: STAFF PAYOUTS */}
        {activeTab === "PAYOUTS" && (
          <div className="p-5 sm:p-6">
            <PayrollLedgerModule
              isSuper={isSuper}
              viewerRole={isHrOfficer ? "HR" : isSuper ? "SUPERADMIN" : "ADMIN"}
              actorName={adminEmail || "Admin"}
              branchId={branchId}
              rateCard={rateCard}
              onPayoutSynced={loadSqlFinanceData}
              onToast={notify}
            />
          </div>
        )}

        {/* TAB 3: AGREEMENTS & INDEMNITY */}
        {activeTab === "AGREEMENTS" && (
          <div className="p-5 sm:p-6 space-y-6">
            <div className="p-4 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
              <div>
                <label className="block text-xs font-semibold text-[#475569] mb-1">
                  Bind to Client / Enrollment (Anonymized Template if Blank)
                </label>
                <select
                  value={agreementSubjectKey}
                  onChange={(e) => handleSelectAgreementSubject(e.target.value)}
                  className="w-full h-11 px-3 rounded-xl border border-[#E2E8F0] bg-white text-sm font-medium"
                >
                  <option value="">Blank Anonymized Agreement Template</option>
                  {combinedRecipients.map((r) => (
                    <option key={r.key} value={r.key}>
                      {r.name} ({r.source})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#475569] mb-1">
                  Effective / Solo Living Start Date
                </label>
                <input
                  type="date"
                  value={agreementEffectiveDate}
                  onChange={(e) => setAgreementEffectiveDate(e.target.value)}
                  className="w-full h-11 px-3 rounded-xl border border-[#E2E8F0] bg-white text-sm font-medium"
                />
              </div>
              <div className="flex gap-2">
                <Button
                  type="button"
                  variant={selectedAgreementDoc === "CARE_PLAN" ? "primary" : "outline"}
                  onClick={() => setSelectedAgreementDoc("CARE_PLAN")}
                  className="flex-1 h-11 rounded-xl text-xs font-semibold"
                >
                  Care Plan &amp; Retainer
                </Button>
                <Button
                  type="button"
                  variant={selectedAgreementDoc === "DEBT_INDEMNITY" ? "primary" : "outline"}
                  onClick={() => setSelectedAgreementDoc("DEBT_INDEMNITY")}
                  className="flex-1 h-11 rounded-xl text-xs font-semibold"
                >
                  Payment &amp; Indemnity
                </Button>
              </div>
            </div>

            {selectedAgreementDoc === "CARE_PLAN" ? (
              <div className="border border-[#E2E8F0] rounded-2xl p-6 sm:p-8 bg-white space-y-6">
                <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#E2E8F0] pb-4">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wider text-[#212E61]">
                      Visiting Angels Caregivers Solutions (VACS) · {branchId.toUpperCase()}
                    </p>
                    <h3 className="text-xl font-bold text-[#1E293B] mt-1">
                      Episodic Client Care Plan &amp; Standby Retainer Agreement
                    </h3>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => window.print()}
                    className="h-10 px-4 rounded-xl text-xs font-semibold gap-1.5 print:hidden"
                  >
                    <Printer size={15} /> Print Agreement
                  </Button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm bg-[#F8FAFC] p-4 rounded-xl border border-[#E2E8F0]">
                  <p>
                    <span className="text-[#475569]">Client Name:</span>{" "}
                    <strong>{activeSubject?.name || "[Client Full Name]"}</strong>
                  </p>
                  <p>
                    <span className="text-[#475569]">Client Phone:</span>{" "}
                    <strong>{activeSubject?.phone || "[Client Phone / WhatsApp]"}</strong>
                  </p>
                  <p>
                    <span className="text-[#475569]">Service Address &amp; Landmarks:</span>{" "}
                    <strong>{activeSubject?.address || "[Confirmed Residential Address]"}</strong>
                  </p>
                  <p>
                    <span className="text-[#475569]">Effective / Solo Living Start Date:</span>{" "}
                    <strong>{activeSubject?.moveInDate || agreementEffectiveDate}</strong>
                  </p>
                </div>

                <div className="space-y-2 text-sm text-[#1E293B] leading-relaxed">
                  <h4 className="font-bold text-[#212E61]">1. Client Care Profile &amp; 5 Approved Support Duties</h4>
                  <p className="text-xs sm:text-sm text-[#475569]">
                    Package: On-Call / Episodic 24-Hour Live-In Non-Medical Support (Qualified HCA / SCA I / SCA II with mandatory 7-day caregiver rotation). Sudden home assistance episodes typically last 1 to 2 weeks.
                  </p>
                  <ul className="list-disc pl-5 space-y-1 text-xs sm:text-sm">
                    <li><strong>Mobility &amp; Physical Comfort:</strong> Walking, standing, safe transfers, positioning, and physical comfort.</li>
                    <li><strong>Companion Monitoring &amp; Check-Ins:</strong> Continuous live-in presence and immediate escalation if health needs change.</li>
                    <li><strong>Errands:</strong> Pharmacy pickups, grocery runs, and essential household errands.</li>
                    <li><strong>Dietician Coordination &amp; Meal Reheating:</strong> Direct communication with the Client&apos;s Dietician; meals delivered ready-to-eat or freezer-stocked requiring reheating and serving only (no unapproved food preparation).</li>
                    <li><strong>Light Housekeeping:</strong> Daily home chores to keep living spaces clean, safe, and clutter-free.</li>
                  </ul>
                </div>

                <div className="space-y-2 text-sm">
                  <h4 className="font-bold text-[#212E61]">2. Non-Medical Scope &amp; Emergency Escalation Contacts</h4>
                  <p className="text-xs sm:text-sm text-[#475569]">
                    VACS is not a hospital, clinic, or medical facility. VACS caregivers do not give clinical advice, give injections, or change medications. Urgent hospital visits escalate immediately to:
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs sm:text-sm bg-[#F8FAFC] p-4 rounded-xl border border-[#E2E8F0]">
                    <p><strong>Primary Emergency Contact:</strong> {activeSubject?.guarantorName || "[To Be Provided]"} ({activeSubject?.guarantorPhone || "Phone"})</p>
                    <p><strong>Secondary Emergency Contact:</strong> {activeSubject?.secondaryContactName || "[To Be Provided]"} ({activeSubject?.secondaryContactPhone || "Phone"})</p>
                    <p><strong>Personal Nurse (Hospital Run):</strong> {activeSubject?.externalContacts?.personalNurseName || "[To Be Provided]"} ({activeSubject?.externalContacts?.personalNursePhone || "Phone"})</p>
                    <p><strong>Preferred Hospital &amp; Dietician:</strong> {activeSubject?.externalContacts?.preferredHospital || activeSubject?.externalContacts?.preferredHospitalName || "[To Be Provided]"} · Dietician: {activeSubject?.externalContacts?.dieticianName || "[To Be Provided]"}</p>
                  </div>
                </div>

                <div className="space-y-2 text-xs sm:text-sm text-[#475569]">
                  <h4 className="font-bold text-sm text-[#212E61]">3. Rapid Call-In Dispatch (2 to 4 Hr Arrival) &amp; Home Access</h4>
                  <p>
                    Upon call-in to Super Admin ({settlementWhatsappPhone}), VACS deploys an assigned caregiver within <strong>2 to 4 hours</strong>. Because mobility assistance may require immediate home entry, a working spare key or door passcode (or guaranteed NOK key release) must be lodged on file before activation.
                  </p>
                  <h4 className="font-bold text-sm text-[#212E61] pt-2">4. Standby Retainer &amp; Active Billing</h4>
                  <p>
                    Standby Retainer: <strong>₦25,000/month</strong> (due 1st of month). Active 24-Hr Live-In Surge: <strong>₦10,500/day</strong> (3-day minimum = <strong>₦31,500</strong>, 7-day block = <strong>₦70,000</strong>, 14-day episode = <strong>₦140,000</strong>), plus private resting space and 3 daily meals or <strong>₦2,500/day (₦17,500/week)</strong> feeding allowance.
                  </p>
                </div>

                {/* Interactive 6-Item Pre-Activation Checklist */}
                <div className="p-4 rounded-xl bg-[#ECFDF5]/60 border border-[#A7F3D0] space-y-3">
                  <div className="flex items-center gap-2 text-sm font-bold text-[#065F46]">
                    <ClipboardCheck size={17} />
                    <span>5. Mandatory 6-Item Pre-Activation Checklist</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {PRE_ACTIVATION_CHECKLIST_ITEMS.map((chk) => (
                      <label
                        key={chk.key}
                        className="flex items-start gap-2.5 p-2.5 rounded-lg bg-white border border-[#A7F3D0] text-xs cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          checked={Boolean(agreementChecklist[chk.key])}
                          onChange={(e) =>
                            setAgreementChecklist((prev) => ({
                              ...prev,
                              [chk.key]: e.target.checked,
                            }))
                          }
                          className="mt-0.5 w-4 h-4 accent-[#212E61]"
                        />
                        <span>
                          <strong className="block text-[#1E293B]">{chk.label}</strong>
                          <span className="text-[#475569]">{chk.helper}</span>
                        </span>
                      </label>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              <div className="border border-[#E2E8F0] rounded-2xl p-6 sm:p-8 bg-white space-y-5">
                <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#E2E8F0] pb-4">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wider text-[#212E61]">
                      Visiting Angels Caregivers Solutions (VACS) · Owerri, Imo State, Nigeria
                    </p>
                    <h3 className="text-xl font-bold text-[#1E293B] mt-1">
                      Master Payment Enforcement, Debt Protection &amp; Client Indemnity Agreement
                    </h3>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => window.print()}
                    className="h-10 px-4 rounded-xl text-xs font-semibold gap-1.5 print:hidden"
                  >
                    <Printer size={15} /> Print Agreement
                  </Button>
                </div>

                <div className="space-y-2 text-xs sm:text-sm text-[#475569] leading-relaxed">
                  <p>
                    <strong className="text-[#1E293B]">1. Zero-Debt Operating Policy:</strong> VACS operates strictly on a prepaid and milestone-settled model. Open credit, post-service IOUs, or deferred payments are prohibited unless explicitly approved in writing by the Super Admin.
                  </p>
                  <p>
                    <strong className="text-[#1E293B]">2. Billing Timing &amp; Enforcement Matrix:</strong>
                  </p>
                  <div className="overflow-x-auto border border-[#E2E8F0] rounded-xl">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[#1E293B]">
                        <tr>
                          <th className="p-3">Billing Category</th>
                          <th className="p-3">Payment Timing / Due Date</th>
                          <th className="p-3">Enforcement Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E2E8F0]">
                        {(["STANDBY_RETAINER", "ACTIVE_CARE_CRISIS", "FEEDING_AND_ERRAND_ALLOWANCE", "ACTIVE_DEPLOYMENT_BALANCE"] as BillingCategory[]).map((cat) => (
                          <tr key={cat}>
                            <td className="p-3 font-semibold text-[#1E293B]">{BILLING_CATEGORY_META[cat].label}</td>
                            <td className="p-3">{BILLING_CATEGORY_META[cat].dueTiming}</td>
                            <td className="p-3 font-semibold text-[#92400E]">{BILLING_CATEGORY_META[cat].enforcementRule}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <p>
                    <strong className="text-[#1E293B]">3. Grace Period &amp; Safe Handover Suspension:</strong> Active deployment balances are due within 24 hours. A maximum grace window of <strong>3 calendar days</strong> applies only where explicitly granted in writing by Super Admin. Unpaid accounts trigger immediate suspension without court order; VACS notifies the Client, Emergency Contacts, and Guarantor for safe handover and assumes zero liability for care gaps after notice.
                  </p>
                  <p>
                    <strong className="text-[#1E293B]">4. Late Surcharge, Co-Payer Liability &amp; Imo State Jurisdiction:</strong> Overdue principal balances incur a <strong>5% monthly administrative surcharge</strong> plus recovery costs. Any signing family sponsor/guarantor is <strong>jointly and severally liable</strong> as co-obligor. Failing <strong>7-day informal resolution</strong>, VACS may pursue legal recovery in the <strong>Courts of Imo State, Nigeria</strong>.
                  </p>
                  <p>
                    <strong className="text-[#1E293B]">5. Non-Medical Scope, Access &amp; Client Indemnity:</strong> VACS is strictly non-medical. VACS is not liable for entry delays caused by missing keys/passcodes or inaccurate medical/dietary disclosures. The Client and Guarantor fully indemnify VACS, its Super Admin, RN Supervisors, staff, and caregivers against third-party claims, household disputes, or unapproved instructions outside VACS scope.
                  </p>
                </div>
              </div>
            )}

            {/* Execution Checkboxes & Save */}
            <div className="p-5 rounded-2xl bg-[#F8FAFC] border border-[#E2E8F0] space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="text-sm font-bold text-[#1E293B] flex items-center gap-2">
                  <Scale size={16} className="text-[#212E61]" />
                  Record Agreement Sign-Offs
                </h4>
                <Button
                  type="button"
                  onClick={handleSaveAgreementRecord}
                  className="h-10 px-5 rounded-xl bg-[#212E61] hover:bg-[#1A2550] text-white text-xs font-semibold"
                >
                  Save Execution Record
                </Button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs font-semibold">
                <label className="flex items-center gap-2.5 p-3 rounded-xl bg-white border border-[#E2E8F0] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={clientSignedCheck}
                    onChange={(e) => setClientSignedCheck(e.target.checked)}
                    className="w-4 h-4 accent-[#212E61]"
                  />
                  <span>Client Signed ({activeSubject?.name || "Client"})</span>
                </label>
                <label className="flex items-center gap-2.5 p-3 rounded-xl bg-white border border-[#E2E8F0] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={guarantorSignedCheck}
                    onChange={(e) => setGuarantorSignedCheck(e.target.checked)}
                    className="w-4 h-4 accent-[#212E61]"
                  />
                  <span>Co-Payer / Guarantor Signed</span>
                </label>
                <label className="flex items-center gap-2.5 p-3 rounded-xl bg-white border border-[#E2E8F0] cursor-pointer">
                  <input
                    type="checkbox"
                    disabled={!isSuper}
                    checked={superSignedCheck}
                    onChange={(e) => setSuperSignedCheck(e.target.checked)}
                    className="w-4 h-4 accent-[#212E61]"
                  />
                  <span>Super Admin Countersigned {!isSuper ? "(Locked)" : ""}</span>
                </label>
              </div>

              {agreements.length > 0 && (
                <div className="pt-2 space-y-2">
                  <p className="text-xs font-bold text-[#475569] uppercase tracking-wider">
                    Saved Client Agreements ({agreements.length})
                  </p>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                    {agreements.slice(0, 6).map((agr) => (
                      <div
                        key={agr.id}
                        className="p-3 rounded-xl bg-white border border-[#E2E8F0] flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="font-bold text-[#1E293B] truncate">{agr.clientName}</p>
                          <p className="text-[#475569] truncate">
                            {agr.agreementType} · Effective {agr.effectiveDate || "Pending"}
                          </p>
                        </div>
                        <span
                          className={cn(
                            "px-2 py-0.5 rounded font-semibold shrink-0",
                            agr.status === "EXECUTED"
                              ? "bg-[#D1FAE5] text-[#065F46]"
                              : "bg-[#FEF3C7] text-[#92400E]"
                          )}
                        >
                          {agr.status}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 4: PAYMENT & REMITTANCE SETTINGS */}
        {activeTab === "GATEWAYS" && (
          <div className="p-6">
            {isSuper ? (
              <form
                onSubmit={handleUpdateSettings}
                className="max-w-2xl bg-[#F8FAFC] p-6 border border-[#E2E8F0] rounded-2xl space-y-4"
              >
                <div className="flex items-center gap-2.5">
                  <Building2 className="text-[#212E61]" size={20} />
                  <h3 className="text-base font-bold text-[#1E293B]">
                    Official Invoice Bank Remittance &amp; Payment Settings
                  </h3>
                </div>
                <p className="text-xs text-[#475569]">
                  Shown on every printed VACS Invoice (VACS-INV-2026-XXX) and settlement confirmation instructions.
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-[#475569] mb-1">
                      Remittance Bank Name
                    </label>
                    <input
                      type="text"
                      value={remittanceBankName}
                      onChange={(e) => setRemittanceBankName(e.target.value)}
                      className="w-full h-11 bg-white border border-[#E2E8F0] rounded-xl px-3.5 text-sm font-medium"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#475569] mb-1">
                      Account Name
                    </label>
                    <input
                      type="text"
                      value={remittanceAccountName}
                      onChange={(e) => setRemittanceAccountName(e.target.value)}
                      className="w-full h-11 bg-white border border-[#E2E8F0] rounded-xl px-3.5 text-sm font-medium"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#475569] mb-1">
                      Account Number (NUBAN)
                    </label>
                    <input
                      type="text"
                      value={remittanceAccountNumber}
                      onChange={(e) => setRemittanceAccountNumber(e.target.value)}
                      className="w-full h-11 bg-white border border-[#E2E8F0] rounded-xl px-3.5 text-sm font-mono font-bold"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#475569] mb-1">
                      Admin Receipt WhatsApp / Phone
                    </label>
                    <input
                      type="text"
                      value={settlementWhatsappPhone}
                      onChange={(e) => setSettlementWhatsappPhone(e.target.value)}
                      className="w-full h-11 bg-white border border-[#E2E8F0] rounded-xl px-3.5 text-sm font-medium"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#475569] mb-1">
                    Paystack Public / Reference Key (Optional)
                  </label>
                  <input
                    type="password"
                    value={paystackKey}
                    onChange={(e) => setPaystackKey(e.target.value)}
                    placeholder="pk_live_..."
                    className="w-full h-11 bg-white border border-[#E2E8F0] rounded-xl px-3.5 text-sm font-mono"
                  />
                </div>

                {saveSuccess && (
                  <p className="text-xs font-bold text-[#065F46]">
                    Remittance and payment gateway details saved.
                  </p>
                )}

                <Button
                  type="submit"
                  className="h-11 px-6 rounded-xl bg-[#212E61] hover:bg-[#1A2550] text-white text-xs font-semibold"
                >
                  Save Payment Settings
                </Button>
              </form>
            ) : (
              <div className="p-8 bg-[#F8FAFC] border border-[#E2E8F0] rounded-2xl max-w-xl space-y-3">
                <div className="flex items-center gap-2 text-sm font-bold text-[#1E293B]">
                  <Lock size={16} className="text-[#475569]" />
                  <span>Agency Remittance Details (Read-Only for Branch Coordinators)</span>
                </div>
                <p className="text-sm text-[#475569]">
                  Bank: <strong className="text-[#1E293B]">{remittanceBankName}</strong> · Account:{" "}
                  <strong className="text-[#1E293B]">{remittanceAccountName}</strong> (
                  <span className="font-mono">{remittanceAccountNumber}</span>)
                </p>
                <p className="text-xs text-[#475569]">
                  Only Super Admin can change settlement bank accounts or payment keys.
                </p>
              </div>
            )}
          </div>
        )}

        {/* TAB: BOOKS & ACCOUNTING LEDGER */}
        {activeTab === "LEDGER" && (
          <div className="p-6 space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-lg font-bold text-[#1E293B]">
                  Accounting Ledger
                </h3>
                <p className="text-xs text-[#475569] mt-0.5">
                  Live double-entry style ledger tracking all client credits, unpaid receivables, and staff payroll debits.
                </p>
              </div>
              {isSuper && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleExportLedger}
                  className="h-10 px-4 rounded-xl text-xs font-semibold gap-2"
                >
                  <FileSpreadsheet size={15} className="text-emerald-600" />
                  Download Ledger CSV
                </Button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 tabular-nums">
              <div className="p-4 rounded-xl bg-[#ECFDF5] border border-[#A7F3D0]">
                <p className="text-xs font-semibold text-[#065F46]">Total Cash Inflow (Paid Invoices)</p>
                <p className="text-xl font-bold text-[#065F46] mt-1">
                  {filteredInvoices.length === 0 ? "—" : formatNaira(totalPaid)}
                </p>
              </div>
              <div className="p-4 rounded-xl bg-[#FEF2F2] border border-[#FECACA]">
                <p className="text-xs font-semibold text-[#991B1B]">Staff Payouts &amp; Payroll Outflow</p>
                <p className="text-xl font-bold text-[#991B1B] mt-1">
                  {(() => {
                    const paidList = filteredPayouts.filter((p) => {
                      const st = String(p.status || "").toUpperCase();
                      return st === "PAID" || st === "COMPLETED";
                    });
                    if (paidList.length === 0) return "—";
                    return formatNaira(
                      paidList.reduce((s, p) => s + Number(p.amount || 0), 0)
                    );
                  })()}
                </p>
              </div>
              <div className="p-4 rounded-xl bg-[#EEF6F6] border border-[#CFE0E5]">
                <p className="text-xs font-semibold text-[#0F4C5C]">Outstanding Receivables</p>
                <p className="text-xl font-bold text-[#212E61] mt-1">
                  {filteredInvoices.length === 0
                    ? "—"
                    : formatNaira(Math.max(0, totalInvoiced - totalPaid))}
                </p>
              </div>
            </div>

            <div className="overflow-x-auto border border-[#E2E8F0] rounded-xl">
              <table className="w-full text-left text-xs sm:text-sm">
                <thead className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-xs font-semibold text-[#475569]">
                  <tr>
                    <th className="p-3.5">Date</th>
                    <th className="p-3.5">Reference</th>
                    <th className="p-3.5">Party / Account</th>
                    <th className="p-3.5">Type</th>
                    <th className="p-3.5">Status</th>
                    <th className="p-3.5 text-right">Amount (₦)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0] tabular-nums">
                  {filteredInvoices.length === 0 && filteredPayouts.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="p-8 text-center text-sm text-[#475569]">
                        No invoices or staff payouts recorded yet.
                      </td>
                    </tr>
                  ) : (
                    [
                      ...filteredInvoices.map((inv) => ({
                        id: `L-INV-${inv.id}`,
                        date: String(inv.createdAt || "").slice(0, 10),
                        ref: inv.invoiceNumber || inv.id,
                        party: inv.clientName || "Client",
                        entryType: "CREDIT (Client Invoice)",
                        status: inv.status,
                        amount: Number(inv.amount || 0),
                        isCredit: true,
                      })),
                      ...filteredPayouts.map((pay) => ({
                        id: `L-PAY-${pay.id}`,
                        date: String(pay.createdAt || "").slice(0, 10),
                        ref: pay.id,
                        party: pay.caregiverName || pay.staffName || "Care Staff",
                        entryType: "DEBIT (Staff Payout)",
                        status: pay.status,
                        amount: Number(pay.amount || 0),
                        isCredit: false,
                      })),
                    ]
                      .sort((a, b) => String(b.date).localeCompare(String(a.date)))
                      .slice(0, 50)
                      .map((row) => (
                        <tr key={row.id} className="hover:bg-slate-50/80">
                          <td className="p-3.5 text-[#667085]">{row.date || "—"}</td>
                          <td className="p-3.5 font-mono font-semibold text-[#212E61]">{row.ref}</td>
                          <td className="p-3.5 font-medium text-[#1E293B]">{row.party}</td>
                          <td className="p-3.5 text-xs font-semibold text-[#475569]">{row.entryType}</td>
                          <td className="p-3.5 text-xs font-semibold">{row.status}</td>
                          <td
                            className={cn(
                              "p-3.5 text-right font-bold",
                              row.isCredit ? "text-[#065F46]" : "text-[#991B1B]"
                            )}
                          >
                            {row.isCredit ? "+" : "-"}
                            {formatNaira(row.amount)}
                          </td>
                        </tr>
                      ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {/* 3-Day Written Grace Modal (Super Admin Only) */}
      {graceModalInvoice && isSuper && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-[#E2E8F0] max-w-md w-full max-h-[90dvh] overflow-y-auto p-5 sm:p-6 space-y-4 shadow-xl">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-lg font-bold text-[#1E293B]">
                Grant Written Grace Period
              </h3>
              <button
                type="button"
                onClick={() => setGraceModalInvoice(null)}
                aria-label="Close grace period modal"
                className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl text-[#475569] hover:text-[#1E293B] hover:bg-[#F7F8FA] cursor-pointer shrink-0"
              >
                <X size={18} />
              </button>
            </div>
            <p className="text-xs sm:text-sm text-[#475569]">
              Invoice <strong>{graceModalInvoice.invoiceNumber || graceModalInvoice.id}</strong> for{" "}
              <strong>{graceModalInvoice.clientName}</strong>. Under VACS policy, grace periods are strictly limited to a maximum of <strong>3 calendar days</strong> and require written Super Admin approval.
            </p>
            <div>
              <label className="block text-xs font-semibold text-[#475569] mb-1">
                Grace Window (Max 3 Calendar Days)
              </label>
              <select
                value={graceDays}
                onChange={(e) => setGraceDays(Math.min(3, Math.max(1, Number(e.target.value))))}
                className="w-full h-11 px-3 rounded-xl border border-[#E2E8F0] text-sm font-semibold"
              >
                <option value={1}>1 Calendar Day</option>
                <option value={2}>2 Calendar Days</option>
                <option value={3}>3 Calendar Days (Policy Maximum)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#475569] mb-1">
                Written Approval Note (Logged to Audit Trail)
              </label>
              <textarea
                rows={2}
                value={graceReason}
                onChange={(e) => setGraceReason(e.target.value)}
                className="w-full p-3 rounded-xl border border-[#E2E8F0] text-sm"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setGraceModalInvoice(null)}
                className="h-10 px-4 rounded-xl text-xs font-semibold"
              >
                Cancel
              </Button>
              <Button
                type="button"
                onClick={async () => {
                  const target = graceModalInvoice;
                  setGraceModalInvoice(null);
                  await handleInvoiceAction(
                    target,
                    "GRANT_GRACE_PERIOD",
                    { gracePeriodDays: graceDays, reason: graceReason },
                    `Written ${graceDays}-calendar-day grace period granted on ${target.invoiceNumber || target.id}.`
                  );
                }}
                className="h-10 px-5 rounded-xl bg-[#212E61] text-white text-xs font-semibold"
              >
                Approve Written Grace
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Official Printable Invoice Modal (Matches VACS Official Invoice Template) */}
      {previewInvoice && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto vacs-invoice-print-backdrop">
          <style>{`
            @media print {
              @page {
                size: A4 portrait;
                margin: 12mm;
              }
              body * {
                visibility: hidden !important;
              }
              #vacs-printable-invoice,
              #vacs-printable-invoice * {
                visibility: visible !important;
              }
              .vacs-invoice-print-backdrop {
                position: static !important;
                background: #FFFFFF !important;
                padding: 0 !important;
              }
              #vacs-printable-invoice {
                position: fixed !important;
                left: 0 !important;
                top: 0 !important;
                width: 100% !important;
                max-width: none !important;
                margin: 0 !important;
                padding: 12mm !important;
                border: none !important;
                box-shadow: none !important;
                border-radius: 0 !important;
                background: #FFFFFF !important;
                z-index: 99999 !important;
                print-color-adjust: exact !important;
                -webkit-print-color-adjust: exact !important;
              }
            }
          `}</style>
          <div id="vacs-printable-invoice" className="bg-white rounded-2xl border border-[#E2E8F0] max-w-3xl w-full p-6 sm:p-8 space-y-6 shadow-2xl my-8">
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#E2E8F0] pb-4">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-[#212E61]">
                  Visiting Angels Caregivers Solutions (VACS)
                </p>
                <h3 className="text-lg sm:text-xl font-bold text-[#263044] mt-0.5">
                  OFFICIAL INVOICE: {previewInvoice.servicePackage || "HOME CARE SERVICE"}
                </h3>
                <p className="text-xs text-[#475569] mt-1">
                  Owerri, Imo State, Nigeria · Website: visitingangels.com.ng · WhatsApp: {settlementWhatsappPhone}
                </p>
              </div>
              <div className="flex items-center gap-2 print:hidden">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    const summary = `VACS INVOICE ${previewInvoice.invoiceNumber || previewInvoice.id}\nClient: ${previewInvoice.clientName}\nAmount Due: ${formatNaira(previewInvoice.amount)}\nDue: ${previewInvoice.dueDate}\nStatus: ${previewInvoice.status}\nRemittance: ${previewInvoice.remittanceBankName || remittanceBankName} - ${previewInvoice.remittanceAccountName || remittanceAccountName} (${previewInvoice.remittanceAccountNumber || remittanceAccountNumber})\nRef: ${previewInvoice.paymentReference || previewInvoice.invoiceNumber}`;
                    navigator.clipboard?.writeText(summary);
                    notify("Invoice summary copied for WhatsApp.");
                  }}
                  className="h-9 px-3 rounded-lg text-xs font-semibold gap-1.5"
                >
                  <Copy size={14} /> Copy Summary
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => window.print()}
                  className="h-9 px-3 rounded-lg text-xs font-semibold gap-1.5"
                >
                  <Printer size={14} /> Print
                </Button>
                <button
                  type="button"
                  onClick={() => setPreviewInvoice(null)}
                  className="p-2 rounded-lg text-[#475569] hover:text-[#1E293B] cursor-pointer"
                  aria-label="Close invoice"
                >
                  <X size={18} />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs sm:text-sm">
              <div className="p-4 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] space-y-1.5">
                <p className="text-xs font-bold uppercase tracking-wider text-[#212E61]">Invoice Details</p>
                <p><span className="text-[#475569]">Invoice Number:</span> <strong className="font-mono">{previewInvoice.invoiceNumber || previewInvoice.id}</strong></p>
                <p><span className="text-[#475569]">Invoice Date:</span> <strong>{String(previewInvoice.createdAt || "").slice(0, 10)}</strong></p>
                <p><span className="text-[#475569]">Payment Due Date:</span> <strong>{previewInvoice.dueDate}</strong></p>
                <p><span className="text-[#475569]">Service Package:</span> <strong>{previewInvoice.servicePackage}</strong></p>
                <p><span className="text-[#475569]">Billing Status:</span> <strong>{previewInvoice.status}</strong></p>
              </div>

              <div className="p-4 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] space-y-1.5">
                <p className="text-xs font-bold uppercase tracking-wider text-[#212E61]">Bill To</p>
                <p><span className="text-[#475569]">Client Name:</span> <strong>{previewInvoice.clientName}</strong></p>
                <p><span className="text-[#475569]">Phone / WhatsApp:</span> <strong>{previewInvoice.clientPhone || "On File"}</strong></p>
                <p><span className="text-[#475569]">Primary NOK / Guarantor:</span> <strong>{previewInvoice.guarantorName || "On File"} {previewInvoice.guarantorPhone ? `(${previewInvoice.guarantorPhone})` : ""}</strong></p>
                <p><span className="text-[#475569]">Secondary NOK:</span> <strong>{previewInvoice.secondaryContactName || "On File"} {previewInvoice.secondaryContactPhone ? `(${previewInvoice.secondaryContactPhone})` : ""}</strong></p>
                <p><span className="text-[#475569]">Service Location:</span> <strong>{previewInvoice.serviceLocation || "Pending Confirmation Prior to Activation"}</strong></p>
              </div>
            </div>

            <div className="overflow-x-auto border border-[#E2E8F0] rounded-xl">
              <table className="w-full text-left text-xs sm:text-sm">
                <thead className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-xs font-semibold text-[#475569]">
                  <tr>
                    <th className="p-3">#</th>
                    <th className="p-3">Description</th>
                    <th className="p-3">Quantity / Period</th>
                    <th className="p-3 text-right">Unit Rate (₦)</th>
                    <th className="p-3 text-right">Amount (₦)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0] tabular-nums">
                  {Array.isArray(previewInvoice.lineItems) && previewInvoice.lineItems.length > 0 ? (
                    previewInvoice.lineItems.map((li: InvoiceLineItem, idx: number) => (
                      <tr key={idx}>
                        <td className="p-3 font-semibold">{li.itemNo || idx + 1}</td>
                        <td className="p-3">
                          <p className="font-bold text-[#1E293B]">{li.description}</p>
                          {li.detail && <p className="text-xs text-[#475569]">{li.detail}</p>}
                        </td>
                        <td className="p-3">{li.quantityLabel || "1 Period"}</td>
                        <td className="p-3 text-right">{Number(li.unitRateNgn || 0).toLocaleString("en-NG", { minimumFractionDigits: 2 })}</td>
                        <td className="p-3 text-right font-bold">
                          {Number(li.amountNgn || 0).toLocaleString("en-NG", { minimumFractionDigits: 2 })}
                          {li.optionalNotice ? "*" : ""}
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td className="p-3 font-semibold">1</td>
                      <td className="p-3 font-bold text-[#1E293B]">{previewInvoice.items}</td>
                      <td className="p-3">1 Period</td>
                      <td className="p-3 text-right">{Number(previewInvoice.originalAmount || previewInvoice.amount || 0).toLocaleString("en-NG", { minimumFractionDigits: 2 })}</td>
                      <td className="p-3 text-right font-bold">{Number(previewInvoice.originalAmount || previewInvoice.amount || 0).toLocaleString("en-NG", { minimumFractionDigits: 2 })}</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="p-4 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] text-xs space-y-1.5">
                <p className="font-bold text-[#212E61] uppercase">Reference Rate Schedule (Future Call-In Deployments)</p>
                <p>• Active 24-Hr Live-In Surge: <strong>₦10,500 / day</strong> (3-day min = ₦31,500)</p>
                <p>• 7-Day Weekly Block: <strong>₦70,000 / week</strong> (14-Day Care Block = ₦140,000)</p>
                <p>• Feeding Allowance: <strong>₦2,500 / day</strong> (₦17,500 / week) if meals not provided</p>
              </div>
              <div className="p-4 rounded-xl bg-[#212E61] text-white text-xs sm:text-sm space-y-1.5 tabular-nums">
                <div className="flex justify-between">
                  <span className="text-teal-100">Subtotal:</span>
                  <span>{formatNaira(previewInvoice.originalAmount || previewInvoice.amount || 0)}</span>
                </div>
                {previewInvoice.lateSurchargeAmount > 0 && (
                  <div className="flex justify-between text-amber-200">
                    <span>Late Admin Surcharge ({previewInvoice.lateSurchargePct || 5}%):</span>
                    <span>+{formatNaira(previewInvoice.lateSurchargeAmount)}</span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span className="text-teal-100">Tax / VAT (Non-Medical Care Services):</span>
                  <span>₦0.00</span>
                </div>
                <div className="flex justify-between border-t border-white/20 pt-2 text-base font-bold">
                  <span>Total Amount Due:</span>
                  <span>{formatNaira(previewInvoice.amount || 0)}</span>
                </div>
              </div>
            </div>

            <div className="p-4 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] text-xs space-y-1">
              <p className="font-bold text-[#1E293B]">Payment Instructions &amp; Remittance Details</p>
              <p>
                Bank Name: <strong>{previewInvoice.remittanceBankName || remittanceBankName}</strong> · Account Name:{" "}
                <strong>{previewInvoice.remittanceAccountName || remittanceAccountName}</strong> · Account Number:{" "}
                <strong className="font-mono">{previewInvoice.remittanceAccountNumber || remittanceAccountNumber}</strong> · Payment Ref:{" "}
                <strong>{previewInvoice.paymentReference || previewInvoice.invoiceNumber || previewInvoice.id}</strong>
              </p>
              <p className="text-[#475569]">
                Confirmation: Please forward payment receipt via WhatsApp ({settlementWhatsappPhone}) to activate coverage. Full standby activation requires confirmed address, preferred hospital, and spare key/passcode on file.
              </p>
              <p className="pt-1 font-semibold text-[#1E293B]">
                Authorized By: {previewInvoice.authorizedBy || "Super Admin / Authorized Representative, Visiting Angels Caregivers Solutions (VACS)"}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Uploaded Bank Receipt Preview Modal */}
      {previewProofImage && (
        <div className="fixed inset-0 z-[130] bg-slate-900/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-[#E2E8F0] max-w-lg w-full max-h-[90dvh] overflow-y-auto p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between gap-2">
              <div>
                <p className="text-xs font-mono font-bold text-[#212E61]">
                  {previewProofImage.reference}
                </p>
                <h3 className="text-base font-bold text-[#1E293B]">
                  Receipt from {previewProofImage.payerName}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setPreviewProofImage(null)}
                className="p-2 rounded-lg text-[#475569] hover:text-[#1E293B] cursor-pointer"
                aria-label="Close receipt preview"
              >
                <X size={18} />
              </button>
            </div>
            <div className="max-h-[70vh] overflow-auto rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-2 flex items-center justify-center">
              {previewProofImage.src.startsWith("data:application/pdf") ? (
                <a
                  href={previewProofImage.src}
                  download={`Receipt-${previewProofImage.reference}.pdf`}
                  className="py-6 px-4 text-sm font-bold text-[#212E61] underline"
                >
                  Download PDF Receipt
                </a>
              ) : (
                <img
                  src={previewProofImage.src}
                  alt={`Transfer proof for ${previewProofImage.reference}`}
                  className="max-w-full h-auto rounded-lg"
                />
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
