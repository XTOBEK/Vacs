import React, { useEffect, useMemo, useState, type FormEvent } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  Calendar,
  CheckCircle2,
  ClipboardList,
  CreditCard,
  Download,
  FileText,
  FolderOpen,
  Heart,
  Mail,
  Phone,
  Plus,
  Search,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  setDoc,
  updateDoc,
} from "firebase/firestore";
import { auth, db, handleFirestoreError, OperationType } from "../../lib/firebase";
import { getAuthenticatedHeaders, matchesStateJurisdiction } from "../../lib/rbac";
import { cn } from "../../lib/utils";
import { Button } from "../ui/Button";
import { CaregiverAssignment } from "../CaregiverAssignment";
import HospitalisationPauseSection from "./HospitalisationPauseSection";
import { logAudit } from "../../lib/audit";
import { formatWatDateTime, formatWatScheduleRange } from "../../lib/nigeriaTime";
import { getVerifiedShiftHours, isShiftAttendanceVerified } from "../../lib/operationalMetrics";
import { DEFAULT_RATE_CARD, SERVICE_TIERS, formatNaira } from "../../lib/vacsTypes";
import type {
  BeneficiaryRecord,
  FamilyAccessRecord,
  HospitalisationCaseRecord,
  SupportTicketRecord,
  TransportRequestRecord,
} from "../../lib/portalTypes";

type RegistryFilter =
  | "ALL"
  | "ACTIVE_CLIENTS"
  | "PENDING_ONBOARDING"
  | "ACTIVE_CARE"
  | "PAUSED"
  | "COMPLETED"
  | "INACTIVE"
  | "AGREEMENT_EXPIRING"
  | "OUTSTANDING_BALANCE";

type ProfileTab =
  | "OVERVIEW"
  | "FAMILY"
  | "AGREEMENT"
  | "CARE_TEAM"
  | "SCHEDULE"
  | "BILLING"
  | "DOCUMENTS";

interface UnifiedFamilyRow {
  accountKey: string;
  accountRef: string;
  accountName: string;
  primaryContactName: string;
  primaryEmail: string;
  phone: string;
  state: string;
  branchId: string;
  beneficiaries: BeneficiaryRecord[];
  beneficiaryCount: number;
  servicePlanLabel: string;
  serviceTier: string;
  assignedCoordinatorName: string;
  assignedCoordinatorId: string;
  assignedCaregiverName: string;
  assignedCaregiverId: string;
  assignedRnName: string;
  assignedRnId: string;
  serviceStatus: "ACTIVE" | "PENDING_ONBOARDING" | "PAUSED" | "COMPLETED" | "INACTIVE";
  agreementStatus: "EXECUTED" | "PENDING_COUNTERSIGN" | "EXPIRING_SOON" | "NONE";
  billingStatus: "PAID" | "OUTSTANDING" | "OVERDUE" | "CREDIT_AVAILABLE";
  outstandingNgn: number;
  creditBalanceNgn: number;
  registrationDate: string;
  commencementDate: string;
  primaryClientDoc: any;
  familyManagerUser: any;
}

export default function ClientsFamiliesConsole({
  user,
  isSuper = false,
  branchId = "owerri",
  viewerRole,
}: {
  user: any;
  isSuper?: boolean;
  branchId?: string;
  viewerRole?: string;
}) {
  const isGlobalScope = isSuper || viewerRole === "HR" || String(user?.role || "").toUpperCase() === "HR";

  const [clients, setClients] = useState<any[]>([]);
  const [beneficiaries, setBeneficiaries] = useState<BeneficiaryRecord[]>([]);
  const [users, setUsers] = useState<any[]>([]);
  const [agreements, setAgreements] = useState<any[]>([]);
  const [shifts, setShifts] = useState<any[]>([]);
  const [invoices, setInvoices] = useState<any[]>([]);
  const [hospitalisations, setHospitalisations] = useState<HospitalisationCaseRecord[]>([]);
  const [familyAccess, setFamilyAccess] = useState<FamilyAccessRecord[]>([]);
  const [tickets, setTickets] = useState<SupportTicketRecord[]>([]);
  const [transportRequests, setTransportRequests] = useState<TransportRequestRecord[]>([]);
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState("");
  const [activeFilter, setActiveFilter] = useState<RegistryFilter>("ALL");
  const [selectedAccountKey, setSelectedAccountKey] = useState<string | null>(null);
  const [profileTab, setProfileTab] = useState<ProfileTab>("OVERVIEW");
  const [notice, setNotice] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  // Modals
  const [showAddClientModal, setShowAddClientModal] = useState(false);
  const [showAddBeneficiaryModal, setShowAddBeneficiaryModal] = useState(false);
  const [showCreateAgreementModal, setShowCreateAgreementModal] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [savingAction, setSavingAction] = useState(false);

  // Add New Client Form
  const [newClientName, setNewClientName] = useState("");
  const [newClientEmail, setNewClientEmail] = useState("");
  const [newClientPhone, setNewClientPhone] = useState("");
  const [newClientAddress, setNewClientAddress] = useState("");
  const [newClientState, setNewClientState] = useState("Imo State");
  const [newClientBranch, setNewClientBranch] = useState(branchId === "global" ? "owerri" : branchId);
  const [newClientBeneficiaryName, setNewClientBeneficiaryName] = useState("");
  const [newClientRelationship, setNewClientRelationship] = useState("Parent");
  const [newClientTier, setNewClientTier] = useState("TIER_2");

  // Add Beneficiary Form
  const [benFamilyUid, setBenFamilyUid] = useState("");
  const [benFullName, setBenFullName] = useState("");
  const [benRelationship, setBenRelationship] = useState("Parent");
  const [benPhone, setBenPhone] = useState("");
  const [benAddress, setBenAddress] = useState("");
  const [benTier, setBenTier] = useState("TIER_2");

  // Create Agreement Form
  const [agrClientId, setAgrClientId] = useState("");
  const [agrType, setAgrType] = useState("COMBINED_CARE_AND_INDEMNITY");
  const [agrTier, setAgrTier] = useState("TIER_2");
  const [agrEffectiveDate, setAgrEffectiveDate] = useState(new Date().toISOString().slice(0, 10));
  const [agrExpiryDate, setAgrExpiryDate] = useState(() => {
    const d = new Date();
    d.setFullYear(d.getFullYear() + 1);
    return d.toISOString().slice(0, 10);
  });
  const [agrBillingFreq, setAgrBillingFreq] = useState("Monthly in Advance");
  const [agrPaymentTerms, setAgrPaymentTerms] = useState("Prepaid before service activation / 1st of month");
  const [agrRetainerNote, setAgrRetainerNote] = useState("25% caregiver retention / 75% client credit during verified hospitalisation where applicable");
  const [agrClientSigned, setAgrClientSigned] = useState(true);
  const [agrSuperSigned, setAgrSuperSigned] = useState(isSuper);

  const loadServerData = async () => {
    try {
      const headers = await getAuthenticatedHeaders();
      const [benRes, agrRes, invRes, hospRes, famRes, tktRes, trnRes] = await Promise.all([
        fetch("/api/family/beneficiaries", { headers }),
        fetch("/api/agreements", { headers }),
        fetch("/api/invoices", { headers }),
        fetch("/api/hospitalisation-cases", { headers }),
        fetch("/api/family/access", { headers }),
        fetch("/api/support-tickets", { headers }),
        fetch("/api/transport-requests", { headers }),
      ]);
      if (benRes.ok) {
        const d = await benRes.json();
        if (Array.isArray(d.beneficiaries)) setBeneficiaries(d.beneficiaries);
      }
      if (agrRes.ok) {
        const d = await agrRes.json();
        if (Array.isArray(d.agreements)) setAgreements(d.agreements);
      }
      if (invRes.ok) {
        const d = await invRes.json();
        if (Array.isArray(d.invoices)) setInvoices(d.invoices);
      }
      if (hospRes.ok) {
        const d = await hospRes.json();
        if (Array.isArray(d.cases)) setHospitalisations(d.cases);
      }
      if (famRes.ok) {
        const d = await famRes.json();
        if (Array.isArray(d.accessList)) setFamilyAccess(d.accessList);
      }
      if (tktRes.ok) {
        const d = await tktRes.json();
        if (Array.isArray(d.tickets)) setTickets(d.tickets);
      }
      if (trnRes.ok) {
        const d = await trnRes.json();
        if (Array.isArray(d.requests)) setTransportRequests(d.requests);
      }
    } catch {
      // Firestore listeners cover offline/static
    }
  };

  useEffect(() => {
    if (!user) {
      setLoading(false);
      return;
    }
    loadServerData();

    const unsubs: Array<() => void> = [];
    unsubs.push(
      onSnapshot(
        collection(db, "clients"),
        (snap) => {
          setClients(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
          setLoading(false);
        },
        (error) => {
          handleFirestoreError(error, OperationType.LIST, "clients");
          setLoading(false);
        }
      )
    );
    unsubs.push(
      onSnapshot(
        collection(db, "users"),
        (snap) => setUsers(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
        () => {}
      )
    );
    unsubs.push(
      onSnapshot(
        collection(db, "beneficiaries"),
        (snap) => {
          const rows = snap.docs.map((d) => ({ id: d.id, ...d.data() })) as BeneficiaryRecord[];
          if (rows.length > 0) setBeneficiaries(rows);
        },
        () => {}
      )
    );
    unsubs.push(
      onSnapshot(
        collection(db, "client_agreements"),
        (snap) => {
          const rows = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
          if (rows.length > 0) setAgreements(rows);
        },
        () => {}
      )
    );
    unsubs.push(
      onSnapshot(collection(db, "shifts"), (snap) => setShifts(snap.docs.map((d) => ({ id: d.id, ...d.data() }))), () => {})
    );
    unsubs.push(
      onSnapshot(collection(db, "invoices"), (snap) => {
        const rows = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        if (rows.length > 0) setInvoices(rows);
      }, () => {})
    );
    unsubs.push(
      onSnapshot(collection(db, "hospitalisation_cases"), (snap) => {
        const rows = snap.docs.map((d) => ({ id: d.id, ...d.data() })) as HospitalisationCaseRecord[];
        if (rows.length > 0) setHospitalisations(rows);
      }, () => {})
    );
    unsubs.push(
      onSnapshot(collection(db, "family_access"), (snap) => {
        const rows = snap.docs.map((d) => ({ id: d.id, ...d.data() })) as FamilyAccessRecord[];
        if (rows.length > 0) setFamilyAccess(rows);
      }, () => {})
    );
    unsubs.push(
      onSnapshot(collection(db, "audit_logs"), (snap) => {
        setAuditLogs(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
      }, () => {})
    );

    return () => unsubs.forEach((u) => u());
  }, [user]);

  const staffList = useMemo(
    () =>
      users.filter((u) => {
        const r = String(u.role || "").toUpperCase();
        return r === "CAREGIVER" || r === "RN" || r === "ADMIN";
      }),
    [users]
  );

  const coordinators = useMemo(
    () => users.filter((u) => String(u.role || "").toUpperCase() === "ADMIN" && !u.isSuper),
    [users]
  );
  const rnSupervisors = useMemo(
    () => users.filter((u) => String(u.role || "").toUpperCase() === "RN"),
    [users]
  );

  // Build Unified Client & Family Account rows from clients + beneficiaries + client users
  const familyRows: UnifiedFamilyRow[] = useMemo(() => {
    const scopedClients = isGlobalScope ? clients : clients.filter((c) => matchesStateJurisdiction(c, user));
    const scopedBeneficiaries = isGlobalScope
      ? beneficiaries
      : beneficiaries.filter((b) => matchesStateJurisdiction(b, user));

    const clientUsers = users.filter((u) => {
      const r = String(u.role || "").toUpperCase();
      return (r === "CLIENT" || r === "PATIENT") && (isGlobalScope || matchesStateJurisdiction(u, user));
    });

    const grouped = new Map<string, { primary: any; benList: BeneficiaryRecord[]; mgrUser: any }>();

    for (const u of clientUsers) {
      if (String(u.subRole || "").toUpperCase() === "CARE_RECIPIENT" && u.familyManagerUid) continue;
      const key = u.uid || u.id;
      grouped.set(key, { primary: null, benList: [], mgrUser: u });
    }

    for (const c of scopedClients) {
      const key = c.familyManagerUid || c.uid || c.id;
      const existing = grouped.get(key) || { primary: null, benList: [], mgrUser: null };
      if (!existing.primary) existing.primary = c;
      const alreadyBen = existing.benList.some((b) => b.id === c.id);
      if (!alreadyBen) {
        existing.benList.push({
          id: c.id,
          accountRef: c.accountRef || `VACS-${String(c.id).slice(-6).toUpperCase()}`,
          familyManagerUid: key,
          familyManagerName: c.familyManagerName || c.fullName || c.name,
          fullName: c.fullName || c.name || "Care Recipient",
          relationship: c.relationship || "Care Recipient",
          phone: c.phone || "",
          address: c.address || "",
          state: c.state || "",
          branchId: c.branchId || "owerri",
          serviceTier: c.serviceTier || c.tier || "TIER_2",
          serviceTierLabel: c.serviceTierLabel || c.tier || "Home Care Plan",
          status: c.status || "ACTIVE",
          assignedCaregiverId: c.assignedCaregiverId || "",
          assignedCaregiverName: c.assignedCaregiverName || "",
          assignedCoordinatorId: c.assignedCoordinatorId || "",
          assignedCoordinatorName: c.assignedCoordinatorName || "",
          assignedRnId: c.assignedRnId || "",
          assignedRnName: c.assignedRnName || "",
          creditBalanceNgn: Number(c.creditBalanceNgn || 0),
          createdAt: c.createdAt || "",
        });
      }
      grouped.set(key, existing);
    }

    for (const b of scopedBeneficiaries) {
      const key = b.familyManagerUid || b.id;
      const existing = grouped.get(key) || { primary: null, benList: [], mgrUser: null };
      const idx = existing.benList.findIndex((x) => x.id === b.id);
      if (idx >= 0) existing.benList[idx] = { ...existing.benList[idx], ...b };
      else existing.benList.push(b);
      grouped.set(key, existing);
    }

    const nowMs = Date.now();
    const thirtyDaysMs = 30 * 24 * 3600 * 1000;

    return Array.from(grouped.entries()).map(([key, entry]) => {
      const p = entry.primary || {};
      const m = entry.mgrUser || {};
      const primaryBen = entry.benList[0];
      const allIds = new Set<string>([key, ...entry.benList.map((b) => b.id)]);

      const acctInvoices = invoices.filter(
        (inv) => allIds.has(inv.clientId) || allIds.has(inv.clientRecordId) || allIds.has(inv.familyManagerUid)
      );
      const outstandingNgn = acctInvoices
        .filter((inv) => {
          const st = String(inv.status || "").toUpperCase();
          return st !== "PAID" && st !== "VOIDED";
        })
        .reduce((acc, inv) => acc + Number(inv.amount || 0), 0);
      const hasOverdue = acctInvoices.some(
        (inv) => String(inv.status || "").toUpperCase() === "OVERDUE_SUSPENDED"
      );

      const acctCredits =
        entry.benList.reduce((acc, b) => acc + Number(b.creditBalanceNgn || 0), 0) +
        hospitalisations
          .filter((h) => allIds.has(h.clientId) || allIds.has(h.beneficiaryId))
          .filter((h) => h.financialStatus === "CREDIT_APPLIED")
          .reduce((acc, h) => acc + Number(h.calculatedClientCreditNgn || 0), 0);

      const acctAgreements = agreements.filter(
        (a) => allIds.has(a.clientId) || allIds.has(a.familyManagerUid)
      );
      const hasExecutedAgr = acctAgreements.some((a) => String(a.status || "").toUpperCase() === "EXECUTED");
      const hasExpiringAgr = acctAgreements.some((a) => {
        if (!a.expiryDate) return false;
        const expMs = Date.parse(a.expiryDate);
        return !Number.isNaN(expMs) && expMs > nowMs && expMs - nowMs <= thirtyDaysMs;
      });
      const agreementStatus: UnifiedFamilyRow["agreementStatus"] = hasExpiringAgr
        ? "EXPIRING_SOON"
        : hasExecutedAgr
        ? "EXECUTED"
        : acctAgreements.length > 0
        ? "PENDING_COUNTERSIGN"
        : "NONE";

      const rawStatus = String(
        primaryBen?.status || p.status || m.status || "ACTIVE"
      ).toUpperCase();
      const serviceStatus: UnifiedFamilyRow["serviceStatus"] =
        rawStatus === "HOSPITALIZED" || rawStatus === "PAUSED"
          ? "PAUSED"
          : rawStatus.includes("PENDING")
          ? "PENDING_ONBOARDING"
          : rawStatus === "COMPLETED"
          ? "COMPLETED"
          : rawStatus === "INACTIVE" || rawStatus === "TERMINATED" || rawStatus === "SUSPENDED"
          ? "INACTIVE"
          : "ACTIVE";

      const billingStatus: UnifiedFamilyRow["billingStatus"] = hasOverdue
        ? "OVERDUE"
        : outstandingNgn > 0
        ? "OUTSTANDING"
        : acctCredits > 0
        ? "CREDIT_AVAILABLE"
        : "PAID";

      const tierCode = primaryBen?.serviceTier || p.serviceTier || p.tier || m.serviceTier || "TIER_2";
      const tierDef = SERVICE_TIERS.find((t) => t.id === tierCode);

      return {
        accountKey: key,
        accountRef: primaryBen?.accountRef || p.accountRef || m.accountRef || `VACS-${key.slice(-6).toUpperCase()}`,
        accountName: m.fullName || p.familyManagerName || p.fullName || primaryBen?.fullName || "Family Account",
        primaryContactName: m.fullName || p.contactName || p.fullName || primaryBen?.familyManagerName || "Primary Contact",
        primaryEmail: m.email || p.email || primaryBen?.familyManagerEmail || "",
        phone: m.phone || p.phone || primaryBen?.phone || "Not provided",
        state: primaryBen?.state || p.state || m.assignedState || "Imo State",
        branchId: primaryBen?.branchId || p.branchId || m.branchId || "owerri",
        beneficiaries: entry.benList,
        beneficiaryCount: entry.benList.length,
        servicePlanLabel: primaryBen?.serviceTierLabel || (tierDef ? `${tierDef.code}: ${tierDef.shortName}` : tierCode),
        serviceTier: tierCode,
        assignedCoordinatorName: primaryBen?.assignedCoordinatorName || p.assignedCoordinatorName || "Unassigned",
        assignedCoordinatorId: primaryBen?.assignedCoordinatorId || p.assignedCoordinatorId || "",
        assignedCaregiverName: primaryBen?.assignedCaregiverName || p.assignedCaregiverName || "Unassigned",
        assignedCaregiverId: primaryBen?.assignedCaregiverId || p.assignedCaregiverId || "",
        assignedRnName: primaryBen?.assignedRnName || p.assignedRnName || "RN Supervision Desk",
        assignedRnId: primaryBen?.assignedRnId || p.assignedRnId || "",
        serviceStatus,
        agreementStatus,
        billingStatus,
        outstandingNgn,
        creditBalanceNgn: acctCredits,
        registrationDate: String(m.createdAt || p.createdAt || primaryBen?.createdAt || "").slice(0, 10) || "Registered",
        commencementDate: String(primaryBen?.commencementDate || p.commencementDate || "").slice(0, 10) || "Pending",
        primaryClientDoc: p.id ? p : primaryBen || m,
        familyManagerUser: m.uid || m.id ? m : null,
      };
    });
  }, [clients, beneficiaries, users, invoices, agreements, hospitalisations, isGlobalScope, user]);

  // 6 Live Summary Metrics
  const summaryStats = useMemo(() => {
    const totalClientAccounts = familyRows.length;
    const activeCareRecipients = familyRows.reduce(
      (acc, r) => acc + r.beneficiaries.filter((b) => String(b.status || "ACTIVE").toUpperCase() === "ACTIVE").length,
      0
    );
    const activeServiceAgreements = agreements.filter(
      (a) => String(a.status || "").toUpperCase() === "EXECUTED"
    ).length;
    const pendingOnboarding = familyRows.filter((r) => r.serviceStatus === "PENDING_ONBOARDING").length;
    const activeCareServices = familyRows.filter((r) => r.serviceStatus === "ACTIVE").length;
    const accountsRequiringAttention = familyRows.filter(
      (r) =>
        r.serviceStatus === "PAUSED" ||
        r.billingStatus === "OVERDUE" ||
        r.billingStatus === "OUTSTANDING" ||
        r.agreementStatus === "EXPIRING_SOON" ||
        r.assignedCaregiverName === "Unassigned"
    ).length;

    return {
      totalClientAccounts,
      activeCareRecipients,
      activeServiceAgreements,
      pendingOnboarding,
      activeCareServices,
      accountsRequiringAttention,
    };
  }, [familyRows, agreements]);

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return familyRows.filter((row) => {
      if (activeFilter === "ACTIVE_CLIENTS" && row.serviceStatus !== "ACTIVE") return false;
      if (activeFilter === "PENDING_ONBOARDING" && row.serviceStatus !== "PENDING_ONBOARDING") return false;
      if (activeFilter === "ACTIVE_CARE" && row.serviceStatus !== "ACTIVE") return false;
      if (activeFilter === "PAUSED" && row.serviceStatus !== "PAUSED") return false;
      if (activeFilter === "COMPLETED" && row.serviceStatus !== "COMPLETED") return false;
      if (activeFilter === "INACTIVE" && row.serviceStatus !== "INACTIVE") return false;
      if (activeFilter === "AGREEMENT_EXPIRING" && row.agreementStatus !== "EXPIRING_SOON") return false;
      if (activeFilter === "OUTSTANDING_BALANCE" && row.outstandingNgn <= 0) return false;

      if (!q) return true;
      const hay = `${row.accountName} ${row.accountRef} ${row.primaryContactName} ${row.primaryEmail} ${row.phone} ${row.servicePlanLabel} ${row.assignedCaregiverName} ${row.assignedCoordinatorName} ${row.state} ${row.beneficiaries.map((b) => b.fullName).join(" ")}`.toLowerCase();
      return hay.includes(q);
    });
  }, [familyRows, activeFilter, search]);

  const selectedProfile = useMemo(
    () => familyRows.find((r) => r.accountKey === selectedAccountKey) || null,
    [familyRows, selectedAccountKey]
  );

  // Actions
  const handleExportCsv = () => {
    const headers = [
      "Client / Family Account",
      "Account Reference",
      "Primary Contact",
      "Email",
      "Phone Number",
      "Number of Beneficiaries",
      "Care Service / Plan",
      "Assigned Coordinator",
      "Assigned Caregiver",
      "Service Status",
      "Agreement Status",
      "Billing Status",
      "Outstanding Balance (NGN)",
      "Registration Date",
    ];
    const csvRows = [
      headers,
      ...filteredRows.map((r) => [
        r.accountName,
        r.accountRef,
        r.primaryContactName,
        r.primaryEmail,
        r.phone,
        String(r.beneficiaryCount),
        r.servicePlanLabel,
        r.assignedCoordinatorName,
        r.assignedCaregiverName,
        r.serviceStatus,
        r.agreementStatus,
        r.billingStatus,
        String(r.outstandingNgn),
        r.registrationDate,
      ]),
    ]
      .map((line) => line.map((cell) => `"${String(cell || "").replace(/"/g, '""')}"`).join(","))
      .join("\n");

    const blob = new Blob([csvRows], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `vacs-clients-families-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleAddNewClient = async (e: FormEvent) => {
    e.preventDefault();
    if (!newClientName.trim() || !newClientEmail.trim()) return;
    setSavingAction(true);
    setNotice(null);
    try {
      const headers = await getAuthenticatedHeaders();
      const tierDef = SERVICE_TIERS.find((t) => t.id === newClientTier);
      const res = await fetch("/api/superadmin/clients", {
        method: "POST",
        headers,
        body: JSON.stringify({
          fullName: newClientName.trim(),
          email: newClientEmail.trim(),
          phone: newClientPhone.trim(),
          address: newClientAddress.trim(),
          state: newClientState,
          branchId: newClientBranch,
          beneficiaryName: newClientBeneficiaryName.trim() || newClientName.trim(),
          relationship: newClientRelationship,
          serviceTier: newClientTier,
          serviceTierLabel: tierDef ? `${tierDef.code}: ${tierDef.shortName}` : newClientTier,
          serviceStatus: "PENDING_ONBOARDING",
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Could not create client account.");
      if (data.user?.uid) {
        await setDoc(doc(db, "users", data.user.uid), data.user, { merge: true }).catch(() => {});
      }
      if (data.beneficiary?.id) {
        await setDoc(doc(db, "beneficiaries", data.beneficiary.id), data.beneficiary, { merge: true }).catch(() => {});
        await setDoc(doc(db, "clients", data.beneficiary.id), { ...data.beneficiary, uid: data.user?.uid }, { merge: true }).catch(() => {});
      }
      setShowAddClientModal(false);
      setNewClientName("");
      setNewClientEmail("");
      setNewClientPhone("");
      setNewClientAddress("");
      setNewClientBeneficiaryName("");
      setNotice({ type: "ok", text: `Client family account "${data.user?.fullName || newClientName}" created.` });
      loadServerData();
    } catch (err: any) {
      setNotice({ type: "err", text: err?.message || "Could not create client account." });
    } finally {
      setSavingAction(false);
    }
  };

  const handleAddBeneficiary = async (e: FormEvent) => {
    e.preventDefault();
    if (!benFullName.trim() || !benFamilyUid) return;
    setSavingAction(true);
    setNotice(null);
    try {
      const headers = await getAuthenticatedHeaders();
      const fam = familyRows.find((r) => r.accountKey === benFamilyUid);
      const tierDef = SERVICE_TIERS.find((t) => t.id === benTier);
      const res = await fetch("/api/family/beneficiaries", {
        method: "POST",
        headers,
        body: JSON.stringify({
          familyManagerUid: benFamilyUid,
          familyManagerName: fam?.primaryContactName || fam?.accountName || "",
          familyManagerEmail: fam?.primaryEmail || "",
          fullName: benFullName.trim(),
          relationship: benRelationship,
          phone: benPhone.trim(),
          address: benAddress.trim(),
          state: fam?.state || "Imo State",
          branchId: fam?.branchId || "owerri",
          serviceTier: benTier,
          serviceTierLabel: tierDef ? `${tierDef.code}: ${tierDef.shortName}` : benTier,
          status: "ACTIVE",
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Could not add beneficiary.");
      if (data.beneficiary?.id) {
        await setDoc(doc(db, "beneficiaries", data.beneficiary.id), data.beneficiary, { merge: true }).catch(() => {});
        await setDoc(doc(db, "clients", data.beneficiary.id), { ...data.beneficiary, uid: benFamilyUid }, { merge: true }).catch(() => {});
      }
      setShowAddBeneficiaryModal(false);
      setBenFullName("");
      setBenPhone("");
      setBenAddress("");
      setNotice({ type: "ok", text: `Care recipient "${data.beneficiary?.fullName || benFullName}" linked.` });
      loadServerData();
    } catch (err: any) {
      setNotice({ type: "err", text: err?.message || "Could not add beneficiary." });
    } finally {
      setSavingAction(false);
    }
  };

  const handleCreateAgreement = async (e: FormEvent) => {
    e.preventDefault();
    const fam = familyRows.find((r) => r.accountKey === agrClientId);
    if (!fam) return;
    setSavingAction(true);
    setNotice(null);
    try {
      const headers = await getAuthenticatedHeaders();
      const agrId = `AGR-${Date.now()}`;
      const tierCfg = DEFAULT_RATE_CARD.tiers[agrTier as keyof typeof DEFAULT_RATE_CARD.tiers];
      const res = await fetch("/api/agreements", {
        method: "POST",
        headers,
        body: JSON.stringify({
          id: agrId,
          clientId: fam.accountKey,
          familyManagerUid: fam.accountKey,
          clientName: fam.accountName,
          clientPhone: fam.phone,
          serviceAddress: fam.beneficiaries[0]?.address || fam.state,
          serviceTier: agrTier,
          agreementType: agrType,
          effectiveDate: agrEffectiveDate,
          expiryDate: agrExpiryDate,
          billingFrequency: agrBillingFreq,
          paymentTerms: agrPaymentTerms,
          retainerProvisions: agrRetainerNote,
          agreedMonthlyRateNgn: tierCfg?.baseMonthlyNgn || 140000,
          clientSigned: agrClientSigned,
          superAdminSigned: isSuper && agrSuperSigned,
          superAdminSignedBy: user?.fullName || user?.email || "Super Admin",
          notes: `Billing: ${agrBillingFreq}. ${agrPaymentTerms}. ${agrRetainerNote}`,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Could not create service agreement.");
      const fullAgr = {
        ...(data.agreement || {}),
        id: agrId,
        agreementRef: `VACS-AGR-${agrId.slice(-5)}`,
        clientId: fam.accountKey,
        familyManagerUid: fam.accountKey,
        clientName: fam.accountName,
        expiryDate: agrExpiryDate,
        billingFrequency: agrBillingFreq,
        paymentTerms: agrPaymentTerms,
        retainerProvisions: agrRetainerNote,
        agreedMonthlyRateNgn: tierCfg?.baseMonthlyNgn || 140000,
        branchId: fam.branchId,
        state: fam.state,
      };
      await setDoc(doc(db, "client_agreements", agrId), fullAgr, { merge: true }).catch(() => {});
      setShowCreateAgreementModal(false);
      setNotice({ type: "ok", text: `Service agreement ${fullAgr.agreementRef} created for ${fam.accountName}.` });
      loadServerData();
    } catch (err: any) {
      setNotice({ type: "err", text: err?.message || "Failed to create agreement." });
    } finally {
      setSavingAction(false);
    }
  };

  const handleDeleteClient = async (row: UnifiedFamilyRow) => {
    if (!isSuper) return;
    setSavingAction(true);
    try {
      for (const b of row.beneficiaries) {
        await deleteDoc(doc(db, "clients", b.id)).catch(() => {});
        await deleteDoc(doc(db, "beneficiaries", b.id)).catch(() => {});
      }
      const idToken = await auth.currentUser?.getIdToken().catch(() => null);
      if (idToken) {
        await fetch(`/api/superadmin/clients/${encodeURIComponent(row.accountKey)}`, {
          method: "DELETE",
          headers: { Authorization: `Bearer ${idToken}` },
        }).catch(() => {});
      }
      await logAudit(
        user?.email || "superadmin",
        "CLIENT_RECORD_DELETED",
        `Deleted client account ${row.accountName} (${row.accountKey})`,
        row.branchId || branchId
      ).catch(() => {});
      setConfirmDeleteId(null);
      if (selectedAccountKey === row.accountKey) setSelectedAccountKey(null);
      setNotice({ type: "ok", text: `Removed client account "${row.accountName}".` });
      loadServerData();
    } catch (err: any) {
      setNotice({ type: "err", text: err?.message || "Could not remove client record." });
    } finally {
      setSavingAction(false);
    }
  };

  const handleUpdateCareTeamOrStatus = async (
    row: UnifiedFamilyRow,
    patch: Record<string, any>,
    auditDetail: string
  ) => {
    try {
      for (const b of row.beneficiaries) {
        await setDoc(doc(db, "clients", b.id), { ...patch, updatedAt: new Date().toISOString() }, { merge: true }).catch(() => {});
        await setDoc(doc(db, "beneficiaries", b.id), { ...patch, updatedAt: new Date().toISOString() }, { merge: true }).catch(() => {});
      }
      await logAudit(user?.email || "admin", "CLIENT_PROFILE_UPDATED", auditDetail, row.branchId || branchId).catch(() => {});
      setNotice({ type: "ok", text: "Client profile updated." });
      loadServerData();
    } catch (err: any) {
      setNotice({ type: "err", text: err?.message || "Could not update client profile." });
    }
  };

  if (!user) {
    return (
      <div className="bg-white border border-[#E6EAF0] rounded-2xl p-10 text-center space-y-2">
        <ShieldAlert size={36} className="mx-auto text-[#86602B]" />
        <h3 className="text-lg font-bold text-[#212E61]">Sign In Required</h3>
        <p className="text-sm text-[#667085]">Please sign in with an authorised staff account to view Clients &amp; Families.</p>
      </div>
    );
  }

  /* ========================================================================
     CLIENT PROFILE DETAIL VIEW (7 TABS)
     ======================================================================== */
  if (selectedProfile) {
    const profileIds = new Set<string>([
      selectedProfile.accountKey,
      ...selectedProfile.beneficiaries.map((b) => b.id),
    ]);
    const profAgreements = agreements.filter(
      (a) => profileIds.has(a.clientId) || profileIds.has(a.familyManagerUid)
    );
    const profShifts = shifts.filter(
      (s) => profileIds.has(s.clientId) || profileIds.has(s.beneficiaryId) || profileIds.has(s.familyManagerUid)
    );
    const profInvoices = invoices.filter(
      (inv) => profileIds.has(inv.clientId) || profileIds.has(inv.clientRecordId) || profileIds.has(inv.familyManagerUid)
    );
    const profHosp = hospitalisations.filter(
      (h) => profileIds.has(h.clientId) || profileIds.has(h.beneficiaryId) || profileIds.has(h.familyManagerUid || "")
    );
    const profAccess = familyAccess.filter((f) => f.familyManagerUid === selectedProfile.accountKey);
    const profTickets = tickets.filter(
      (t) => profileIds.has(t.familyManagerUid) || profileIds.has(t.beneficiaryId)
    );
    const profTransport = transportRequests.filter(
      (tr) => tr.clientId && profileIds.has(tr.clientId)
    );
    const profAudit = auditLogs.filter((a) =>
      String(a.details || "").toLowerCase().includes(selectedProfile.accountName.toLowerCase()) ||
      String(a.details || "").includes(selectedProfile.accountKey)
    );

    return (
      <div className="space-y-6 font-sans text-[#263044]">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <button
              type="button"
              onClick={() => setSelectedAccountKey(null)}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#667085] hover:text-[#212E61] cursor-pointer"
            >
              <ArrowLeft size={14} />
              <span>Back to Clients &amp; Families</span>
            </button>
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="text-2xl sm:text-[28px] font-bold text-[#212E61] tracking-tight">
                {selectedProfile.accountName}
              </h2>
              <span className="px-2.5 py-0.5 rounded-full bg-[#EEF6F6] border border-[#A3C7CF] text-xs font-bold text-[#212E61]">
                {selectedProfile.accountRef}
              </span>
              <span
                className={cn(
                  "px-2.5 py-0.5 rounded-full border text-xs font-semibold",
                  selectedProfile.serviceStatus === "ACTIVE"
                    ? "bg-[#D1FAE5] text-[#065F46] border-[#A7F3D0]"
                    : selectedProfile.serviceStatus === "PAUSED"
                    ? "bg-[#FEF3C7] text-[#92400E] border-[#FDE68A]"
                    : "bg-[#F7F8FA] text-[#475569] border-[#E6EAF0]"
                )}
              >
                {selectedProfile.serviceStatus.replace(/_/g, " ")}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setBenFamilyUid(selectedProfile.accountKey);
                setShowAddBeneficiaryModal(true);
              }}
              className="h-10 px-4 rounded-xl text-xs font-semibold gap-1.5"
            >
              <Plus size={14} /> Add Beneficiary
            </Button>
            <Button
              type="button"
              onClick={() => {
                setAgrClientId(selectedProfile.accountKey);
                setShowCreateAgreementModal(true);
              }}
              className="h-10 px-4 rounded-xl bg-[#212E61] text-white text-xs font-bold gap-1.5"
            >
              <FileText size={14} /> Create Agreement
            </Button>
          </div>
        </div>

        {notice && (
          <div
            className={cn(
              "p-3.5 rounded-xl border text-xs font-semibold flex items-center justify-between",
              notice.type === "ok"
                ? "bg-[#D1FAE5] border-[#A7F3D0] text-[#065F46]"
                : "bg-[#FEE2E2] border-[#FECACA] text-[#991B1B]"
            )}
          >
            <span>{notice.text}</span>
            <button type="button" onClick={() => setNotice(null)} className="underline cursor-pointer">
              Dismiss
            </button>
          </div>
        )}

        {/* 7 Profile Tabs */}
        <div className="flex flex-wrap gap-1.5 border-b border-[#E6EAF0] pb-3">
          {(
            [
              { id: "OVERVIEW", label: "A. Overview" },
              { id: "FAMILY", label: "B. Family & Beneficiaries" },
              { id: "AGREEMENT", label: "C. Service Agreement" },
              { id: "CARE_TEAM", label: "D. Care Team" },
              { id: "SCHEDULE", label: "E. Care Schedule" },
              { id: "BILLING", label: "F. Billing & Payments" },
              { id: "DOCUMENTS", label: "G. Documents & History" },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setProfileTab(t.id)}
              className={cn(
                "px-3.5 py-2 rounded-xl text-xs font-semibold border cursor-pointer transition-colors",
                profileTab === t.id
                  ? "bg-[#212E61] text-white border-[#212E61]"
                  : "bg-white text-[#475569] border-[#E6EAF0] hover:text-[#212E61]"
              )}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* TAB A: OVERVIEW */}
        {profileTab === "OVERVIEW" && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-7 bg-white border border-[#E6EAF0] rounded-2xl p-6 space-y-4">
              <h3 className="text-base font-bold text-[#212E61]">Account &amp; Family Contact Information</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                <div><p className="text-[#667085]">Family Account</p><p className="font-bold text-[#212E61] mt-0.5">{selectedProfile.accountName}</p></div>
                <div><p className="text-[#667085]">Account Reference</p><p className="font-bold text-[#212E61] mt-0.5">{selectedProfile.accountRef}</p></div>
                <div><p className="text-[#667085]">Primary Contact</p><p className="font-semibold text-[#263044] mt-0.5">{selectedProfile.primaryContactName}</p></div>
                <div><p className="text-[#667085]">Phone / Email</p><p className="font-semibold text-[#263044] mt-0.5">{selectedProfile.phone} · {selectedProfile.primaryEmail || "N/A"}</p></div>
                <div><p className="text-[#667085]">Registration Date</p><p className="font-semibold text-[#263044] mt-0.5">{selectedProfile.registrationDate}</p></div>
                <div><p className="text-[#667085]">Service Commencement Date</p><p className="font-semibold text-[#263044] mt-0.5">{selectedProfile.commencementDate}</p></div>
                <div><p className="text-[#667085]">Current Service Plan</p><p className="font-bold text-[#212E61] mt-0.5">{selectedProfile.servicePlanLabel}</p></div>
                <div><p className="text-[#667085]">State / Hub</p><p className="font-semibold text-[#263044] mt-0.5">{selectedProfile.state}</p></div>
              </div>
            </div>

            <div className="lg:col-span-5 bg-white border border-[#E6EAF0] rounded-2xl p-6 space-y-4">
              <h3 className="text-base font-bold text-[#212E61]">Service Status &amp; Coordinator</h3>
              <div className="space-y-3 text-xs">
                <div>
                  <label className="block font-semibold text-[#667085] mb-1">Update Service Status</label>
                  <select
                    value={selectedProfile.serviceStatus}
                    onChange={(e) =>
                      handleUpdateCareTeamOrStatus(
                        selectedProfile,
                        { status: e.target.value },
                        `Changed service status of ${selectedProfile.accountName} to ${e.target.value}`
                      )
                    }
                    className="w-full h-10 px-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-xs font-bold text-[#212E61]"
                  >
                    <option value="ACTIVE">Active Care Service</option>
                    <option value="PENDING_ONBOARDING">Pending Onboarding</option>
                    <option value="PAUSED">Temporarily Paused</option>
                    <option value="COMPLETED">Completed Service</option>
                    <option value="INACTIVE">Inactive Account</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-[#667085] mb-1">Assigned Coordinator</label>
                  <select
                    value={selectedProfile.assignedCoordinatorId}
                    onChange={(e) => {
                      const coord = coordinators.find((c) => (c.uid || c.id) === e.target.value);
                      handleUpdateCareTeamOrStatus(
                        selectedProfile,
                        {
                          assignedCoordinatorId: e.target.value,
                          assignedCoordinatorName: coord?.fullName || coord?.email || "Coordinator",
                        },
                        `Assigned coordinator ${coord?.fullName || e.target.value} to ${selectedProfile.accountName}`
                      );
                    }}
                    className="w-full h-10 px-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-xs font-semibold text-[#212E61]"
                  >
                    <option value="">Select State Coordinator...</option>
                    {coordinators.map((c) => (
                      <option key={c.uid || c.id} value={c.uid || c.id}>
                        {c.fullName || c.email} ({c.assignedState || c.branchId})
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB B: FAMILY & BENEFICIARIES */}
        {profileTab === "FAMILY" && (
          <div className="space-y-5">
            <div className="bg-white border border-[#E6EAF0] rounded-2xl p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-bold text-[#212E61]">Linked Care Recipients (Beneficiaries)</h3>
                <Button
                  size="sm"
                  onClick={() => {
                    setBenFamilyUid(selectedProfile.accountKey);
                    setShowAddBeneficiaryModal(true);
                  }}
                  className="h-9 px-3.5 rounded-xl bg-[#212E61] text-white text-xs font-bold gap-1"
                >
                  <Plus size={14} /> Add Beneficiary
                </Button>
              </div>
              {selectedProfile.beneficiaries.length === 0 ? (
                <p className="text-sm text-[#667085]">No beneficiaries linked to this account.</p>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {selectedProfile.beneficiaries.map((b) => (
                    <div key={b.id} className="p-4 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] space-y-1.5 text-xs">
                      <div className="flex items-center justify-between">
                        <p className="text-sm font-bold text-[#212E61]">{b.fullName}</p>
                        <span className="px-2 py-0.5 rounded-full bg-white border border-[#E6EAF0] font-semibold">
                          {b.status}
                        </span>
                      </div>
                      <p className="text-[#667085]">Relationship: {b.relationship || "Care Recipient"} · Ref: {b.accountRef || b.id}</p>
                      <p className="text-[#475569]">Plan: {b.serviceTierLabel || b.serviceTier} · Address: {b.address || b.state || "Registered"}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="bg-white border border-[#E6EAF0] rounded-2xl p-6 space-y-3">
              <h3 className="text-base font-bold text-[#212E61]">Authorised Family Contacts &amp; Access Permissions</h3>
              <p className="text-xs text-[#667085]">
                Primary Family Manager: <strong className="text-[#212E61]">{selectedProfile.primaryContactName}</strong> ({selectedProfile.primaryEmail || selectedProfile.phone})
              </p>
              {profAccess.length === 0 ? (
                <p className="text-xs text-[#667085]">No additional authorised family contacts have been invited yet.</p>
              ) : (
                <div className="divide-y divide-[#E6EAF0]">
                  {profAccess.map((acc) => (
                    <div key={acc.id} className="py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div>
                        <p className="font-bold text-[#212E61]">{acc.inviteeName} ({acc.relationship})</p>
                        <p className="text-[#667085]">{acc.inviteeEmail} · Role: {acc.accessRole.replace(/_/g, " ")}</p>
                      </div>
                      <span className="px-2.5 py-0.5 rounded-full bg-[#F7F8FA] border border-[#E6EAF0] font-semibold">
                        {acc.status}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB C: SERVICE AGREEMENT */}
        {profileTab === "AGREEMENT" && (
          <div className="bg-white border border-[#E6EAF0] rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-[#212E61]">Service Agreements</h3>
              <Button
                size="sm"
                onClick={() => {
                  setAgrClientId(selectedProfile.accountKey);
                  setShowCreateAgreementModal(true);
                }}
                className="h-9 px-3.5 rounded-xl bg-[#212E61] text-white text-xs font-bold gap-1"
              >
                <Plus size={14} /> Create Service Agreement
              </Button>
            </div>
            {profAgreements.length === 0 ? (
              <div className="p-8 rounded-xl bg-[#F7F8FA] border border-dashed border-[#E6EAF0] text-center space-y-2">
                <p className="text-sm font-bold text-[#212E61]">No active agreement found</p>
                <p className="text-xs text-[#667085]">Create a formal service agreement to document rates, payment terms, and signature status.</p>
              </div>
            ) : (
              <div className="space-y-3">
                {profAgreements.map((agr) => (
                  <div key={agr.id} className="p-4 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] space-y-2 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-sm font-bold text-[#212E61]">
                        {agr.agreementRef || agr.id} · {agr.agreementType || "Care Service Agreement"}
                      </p>
                      <span className="px-2.5 py-0.5 rounded-full bg-[#D1FAE5] text-[#065F46] border border-[#A7F3D0] font-semibold">
                        {agr.status || "DRAFT"}
                      </span>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[#475569]">
                      <div>Commencement: <strong>{agr.effectiveDate || "Pending"}</strong></div>
                      <div>Renewal / Expiry: <strong>{agr.expiryDate || "Open"}</strong></div>
                      <div>Billing Frequency: <strong>{agr.billingFrequency || "Monthly"}</strong></div>
                      <div>Agreed Rate: <strong>{agr.agreedMonthlyRateNgn ? formatNaira(agr.agreedMonthlyRateNgn) : agr.serviceTier}</strong></div>
                    </div>
                    {agr.retainerProvisions && (
                      <p className="text-[#475569]">Retainer Provisions: {agr.retainerProvisions}</p>
                    )}
                    <p className="text-[#667085]">
                      Signatures: Client {agr.clientSigned ? "Signed" : "Pending"} · VACS Admin {agr.superAdminSigned ? "Countersigned" : "Pending"}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* TAB D: CARE TEAM */}
        {profileTab === "CARE_TEAM" && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="bg-white border border-[#E6EAF0] rounded-2xl p-6 space-y-4">
              <h3 className="text-base font-bold text-[#212E61]">Caregiver Assignment</h3>
              <CaregiverAssignment
                client={{ uid: selectedProfile.accountKey, ...selectedProfile.primaryClientDoc }}
                staffList={staffList}
              />
            </div>

            <div className="bg-white border border-[#E6EAF0] rounded-2xl p-6 space-y-4">
              <h3 className="text-base font-bold text-[#212E61]">RN Oversight &amp; Coordination</h3>
              <div className="space-y-3 text-xs">
                <div>
                  <label className="block font-semibold text-[#667085] mb-1">Supervising Registered Nurse (RN)</label>
                  <select
                    value={selectedProfile.assignedRnId}
                    onChange={(e) => {
                      const rn = rnSupervisors.find((r) => (r.uid || r.id) === e.target.value);
                      handleUpdateCareTeamOrStatus(
                        selectedProfile,
                        { assignedRnId: e.target.value, assignedRnName: rn?.fullName || rn?.email || "RN Supervisor" },
                        `Assigned RN ${rn?.fullName || e.target.value} to ${selectedProfile.accountName}`
                      );
                    }}
                    className="w-full h-10 px-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-xs font-semibold text-[#212E61]"
                  >
                    <option value="">Select RN Supervisor...</option>
                    {rnSupervisors.map((r) => (
                      <option key={r.uid || r.id} value={r.uid || r.id}>
                        {r.fullName || r.email}
                      </option>
                    ))}
                  </select>
                </div>
                <p className="text-[#667085]">
                  Assigned Caregiver: <strong className="text-[#212E61]">{selectedProfile.assignedCaregiverName}</strong>
                </p>
                <p className="text-[#667085]">
                  Assigned Coordinator: <strong className="text-[#212E61]">{selectedProfile.assignedCoordinatorName}</strong>
                </p>
              </div>
            </div>
          </div>
        )}

        {/* TAB E: CARE SCHEDULE */}
        {profileTab === "SCHEDULE" && (
          <div className="bg-white border border-[#E6EAF0] rounded-2xl p-6 space-y-4">
            <h3 className="text-base font-bold text-[#212E61]">Care Visits &amp; Verified Service History</h3>
            {profShifts.length === 0 ? (
              <p className="text-sm text-[#667085]">No visits scheduled for this client account yet.</p>
            ) : (
              <div className="divide-y divide-[#E6EAF0]">
                {profShifts.map((s) => {
                  const verified = isShiftAttendanceVerified(s);
                  return (
                    <div key={s.id} className="py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div>
                        <p className="font-bold text-[#212E61]">{s.date || "Scheduled"} · {formatWatScheduleRange(s.startTime || "08:00", s.endTime || "16:00")}</p>
                        <p className="text-[#667085]">Caregiver: {s.caregiverName || "Assigned Caregiver"} {verified ? `· ${getVerifiedShiftHours(s)} verified hrs` : ""}</p>
                      </div>
                      <span className={cn("px-2.5 py-0.5 rounded-full border font-semibold", verified ? "bg-[#D1FAE5] text-[#065F46] border-[#A7F3D0]" : "bg-[#F7F8FA] text-[#475569] border-[#E6EAF0]")}>
                        {verified ? "Verified Completed" : s.status || "SCHEDULED"}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* TAB F: BILLING & PAYMENTS */}
        {profileTab === "BILLING" && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="bg-white border border-[#E6EAF0] rounded-2xl p-4">
                <p className="text-xs text-[#667085]">Outstanding Balance</p>
                <p className="text-2xl font-extrabold text-[#212E61] mt-1">{formatNaira(selectedProfile.outstandingNgn)}</p>
              </div>
              <div className="bg-white border border-[#E6EAF0] rounded-2xl p-4">
                <p className="text-xs text-[#667085]">Client Credit Balance</p>
                <p className="text-2xl font-extrabold text-[#065F46] mt-1">{formatNaira(selectedProfile.creditBalanceNgn)}</p>
              </div>
              <div className="bg-white border border-[#E6EAF0] rounded-2xl p-4">
                <p className="text-xs text-[#667085]">Refund Requests</p>
                <p className="text-2xl font-extrabold text-[#92400E] mt-1">
                  {profHosp.filter((h) => h.financialStatus === "REFUND_REQUESTED").length}
                </p>
              </div>
            </div>

            <div className="bg-white border border-[#E6EAF0] rounded-2xl p-6 space-y-3">
              <h3 className="text-base font-bold text-[#212E61]">Invoices &amp; Transactions</h3>
              {profInvoices.length === 0 ? (
                <p className="text-sm text-[#667085]">No outstanding billing records.</p>
              ) : (
                <div className="divide-y divide-[#E6EAF0]">
                  {profInvoices.map((inv) => (
                    <div key={inv.id} className="py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div>
                        <p className="font-bold text-[#212E61]">{inv.invoiceNumber || inv.id}</p>
                        <p className="text-[#667085]">{inv.servicePackage || "Care Billing"} · {inv.dueDate || ""}</p>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="font-bold text-[#212E61]">{formatNaira(Number(inv.amount || 0))}</span>
                        <span className="px-2.5 py-0.5 rounded-full bg-[#F7F8FA] border border-[#E6EAF0] font-semibold">
                          {inv.status}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB G: DOCUMENTS & HISTORY */}
        {profileTab === "DOCUMENTS" && (
          <div className="space-y-5">
            {profTransport.length > 0 && (
              <div className="bg-white border border-[#E6EAF0] rounded-2xl p-6 space-y-3">
                <h3 className="text-base font-bold text-[#212E61]">Client-Linked Transport Service Requests</h3>
                {profTransport.map((tr) => (
                  <div key={tr.id} className="p-3 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] flex items-center justify-between text-xs">
                    <span>{tr.requestNumber}: {tr.originState} → {tr.destinationState} ({tr.purpose})</span>
                    <span className="font-semibold">{tr.status}</span>
                  </div>
                ))}
              </div>
            )}

            <div className="bg-white border border-[#E6EAF0] rounded-2xl p-6 space-y-3">
              <h3 className="text-base font-bold text-[#212E61]">Correspondence &amp; Audit History</h3>
              {profTickets.length === 0 && profAudit.length === 0 ? (
                <p className="text-sm text-[#667085]">No correspondence or audit events recorded for this account yet.</p>
              ) : (
                <div className="space-y-2 text-xs">
                  {profTickets.map((t) => (
                    <div key={t.id} className="p-3 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0]">
                      <strong>{t.ticketNumber}</strong> — {t.subject} ({t.status})
                    </div>
                  ))}
                  {profAudit.slice(0, 15).map((a) => (
                    <div key={a.id} className="p-3 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0]">
                      <strong>{a.action}</strong>: {a.details}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    );
  }

  /* ========================================================================
     MAIN CLIENTS & FAMILIES WORKSPACE
     ======================================================================== */
  return (
    <div className="space-y-6 font-sans text-[#263044]">
      {/* 1. Page Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl sm:text-[28px] font-bold text-[#212E61] tracking-tight">
            Clients &amp; Families
          </h2>
          <p className="text-sm text-[#667085] mt-1">
            Manage client accounts, family contacts, care recipients, service agreements and ongoing care services from one central workspace.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Button
            type="button"
            onClick={() => setShowAddClientModal(true)}
            className="h-10 px-4 rounded-xl bg-[#212E61] hover:bg-[#1A2550] text-white text-xs font-bold gap-1.5"
          >
            <UserPlus size={15} />
            <span>Add New Client</span>
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              setBenFamilyUid(familyRows[0]?.accountKey || "");
              setShowAddBeneficiaryModal(true);
            }}
            className="h-10 px-4 rounded-xl text-xs font-semibold gap-1.5"
          >
            <Plus size={15} />
            <span>Add Beneficiary</span>
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              setAgrClientId(familyRows[0]?.accountKey || "");
              setShowCreateAgreementModal(true);
            }}
            className="h-10 px-4 rounded-xl text-xs font-semibold gap-1.5"
          >
            <FileText size={15} />
            <span>Create Service Agreement</span>
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={handleExportCsv}
            className="h-10 px-4 rounded-xl text-xs font-semibold gap-1.5"
          >
            <Download size={15} />
            <span>Export Client Records</span>
          </Button>
        </div>
      </div>

      {notice && (
        <div
          className={cn(
            "p-3.5 rounded-xl border text-xs font-semibold flex items-center justify-between gap-3",
            notice.type === "ok"
              ? "bg-[#D1FAE5] border-[#A7F3D0] text-[#065F46]"
              : "bg-[#FEE2E2] border-[#FECACA] text-[#991B1B]"
          )}
        >
          <span>{notice.text}</span>
          <button type="button" onClick={() => setNotice(null)} className="underline cursor-pointer">
            Dismiss
          </button>
        </div>
      )}

      {/* 2. Dashboard Summary (6 Live Firebase KPI Cards linking to filtered records) */}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3.5">
        {[
          { label: "Total Client Accounts", value: summaryStats.totalClientAccounts, filter: "ALL" as RegistryFilter, tone: "border-[#E6EAF0]" },
          { label: "Active Care Recipients", value: summaryStats.activeCareRecipients, filter: "ACTIVE_CARE" as RegistryFilter, tone: "border-[#A7F3D0]" },
          { label: "Active Service Agreements", value: summaryStats.activeServiceAgreements, filter: "ALL" as RegistryFilter, tone: "border-[#A3C7CF]" },
          { label: "Pending Onboarding", value: summaryStats.pendingOnboarding, filter: "PENDING_ONBOARDING" as RegistryFilter, tone: "border-[#FDE68A]" },
          { label: "Active Care Services", value: summaryStats.activeCareServices, filter: "ACTIVE_CLIENTS" as RegistryFilter, tone: "border-[#BFDBFE]" },
          { label: "Accounts Requiring Attention", value: summaryStats.accountsRequiringAttention, filter: "OUTSTANDING_BALANCE" as RegistryFilter, tone: "border-[#FECACA]" },
        ].map((card) => (
          <button
            key={card.label}
            type="button"
            onClick={() => setActiveFilter(card.filter)}
            className={cn(
              "bg-white rounded-2xl border p-4 text-left transition-all hover:border-[#212E61] cursor-pointer shadow-xs",
              card.tone,
              activeFilter === card.filter && card.filter !== "ALL" ? "ring-2 ring-[#212E61]/20" : ""
            )}
          >
            <p className="text-2xl font-extrabold text-[#212E61] tabular-nums">{card.value}</p>
            <p className="text-xs font-medium text-[#667085] mt-1">{card.label}</p>
          </button>
        ))}
      </div>

      {/* 3. Client Registry Table */}
      <section className="bg-white border border-[#E6EAF0] rounded-2xl overflow-hidden shadow-xs">
        <div className="p-4 sm:p-5 border-b border-[#E6EAF0] space-y-3">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <h3 className="text-base sm:text-lg font-bold text-[#212E61]">Client Registry</h3>
            <div className="relative w-full md:w-80">
              <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#667085]" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search account, contact, phone, caregiver..."
                className="w-full h-10 pl-9 pr-3.5 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-xs outline-none focus:border-[#212E61]"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { id: "ALL", label: "All Accounts" },
                { id: "ACTIVE_CLIENTS", label: "Active Clients" },
                { id: "PENDING_ONBOARDING", label: "Pending Onboarding" },
                { id: "ACTIVE_CARE", label: "Active Care Services" },
                { id: "PAUSED", label: "Temporarily Paused" },
                { id: "COMPLETED", label: "Completed Services" },
                { id: "INACTIVE", label: "Inactive Accounts" },
                { id: "AGREEMENT_EXPIRING", label: "Agreement Expiring" },
                { id: "OUTSTANDING_BALANCE", label: "Outstanding Balances" },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setActiveFilter(f.id)}
                className={cn(
                  "px-3 py-1.5 rounded-xl text-xs font-semibold border cursor-pointer transition-colors",
                  activeFilter === f.id
                    ? "bg-[#212E61] text-white border-[#212E61]"
                    : "bg-[#F7F8FA] text-[#475569] border-[#E6EAF0] hover:text-[#212E61]"
                )}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <div className="p-12 text-center text-sm text-[#667085]">Loading client &amp; family records...</div>
        ) : filteredRows.length === 0 ? (
          <div className="p-12 text-center space-y-3">
            <Users size={36} className="mx-auto text-[#A3C7CF]" />
            <p className="text-base font-bold text-[#212E61]">
              {familyRows.length === 0
                ? "No clients have been registered yet."
                : "No client accounts match this filter."}
            </p>
            <p className="text-sm text-[#667085] max-w-md mx-auto">
              {familyRows.length === 0
                ? "Register a family account or approve a client care enrollment to begin managing care services."
                : "Try clearing your search or switching to All Accounts."}
            </p>
            {familyRows.length === 0 && (
              <Button type="button" onClick={() => setShowAddClientModal(true)} className="h-10 px-5 rounded-xl bg-[#212E61] text-white text-xs font-bold">
                Add New Client
              </Button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#F7F8FA] border-b border-[#E6EAF0] text-[11px] font-bold uppercase tracking-wider text-[#667085]">
                  <th className="p-3.5 whitespace-nowrap">Client / Family Account</th>
                  <th className="p-3.5 whitespace-nowrap">Account Ref</th>
                  <th className="p-3.5 whitespace-nowrap">Primary Contact</th>
                  <th className="p-3.5 whitespace-nowrap">Phone Number</th>
                  <th className="p-3.5 whitespace-nowrap text-center">Beneficiaries</th>
                  <th className="p-3.5 whitespace-nowrap">Care Service / Plan</th>
                  <th className="p-3.5 whitespace-nowrap">Assigned Coordinator</th>
                  <th className="p-3.5 whitespace-nowrap">Assigned Caregiver</th>
                  <th className="p-3.5 whitespace-nowrap">Service Status</th>
                  <th className="p-3.5 whitespace-nowrap">Agreement</th>
                  <th className="p-3.5 whitespace-nowrap">Billing Status</th>
                  <th className="p-3.5 whitespace-nowrap">Registered</th>
                  <th className="p-3.5 whitespace-nowrap text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E6EAF0]">
                {filteredRows.map((row) => (
                  <tr key={row.accountKey} className="hover:bg-[#F7F8FA]/80 transition-colors">
                    <td className="p-3.5 font-bold text-[#212E61] whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedAccountKey(row.accountKey);
                          setProfileTab("OVERVIEW");
                        }}
                        className="hover:underline text-left cursor-pointer"
                      >
                        {row.accountName}
                      </button>
                      <p className="text-[11px] font-normal text-[#667085]">{row.state}</p>
                    </td>
                    <td className="p-3.5 font-mono font-semibold text-[#475569] whitespace-nowrap">{row.accountRef}</td>
                    <td className="p-3.5 text-[#263044] whitespace-nowrap">{row.primaryContactName}</td>
                    <td className="p-3.5 text-[#475569] whitespace-nowrap">{row.phone}</td>
                    <td className="p-3.5 text-center font-bold text-[#212E61]">{row.beneficiaryCount}</td>
                    <td className="p-3.5 text-[#263044] whitespace-nowrap">{row.servicePlanLabel}</td>
                    <td className="p-3.5 text-[#475569] whitespace-nowrap">{row.assignedCoordinatorName}</td>
                    <td className="p-3.5 text-[#475569] whitespace-nowrap">{row.assignedCaregiverName}</td>
                    <td className="p-3.5 whitespace-nowrap">
                      <span
                        className={cn(
                          "px-2.5 py-0.5 rounded-full border text-[11px] font-semibold",
                          row.serviceStatus === "ACTIVE"
                            ? "bg-[#D1FAE5] text-[#065F46] border-[#A7F3D0]"
                            : row.serviceStatus === "PAUSED"
                            ? "bg-[#FEF3C7] text-[#92400E] border-[#FDE68A]"
                            : "bg-[#F7F8FA] text-[#475569] border-[#E6EAF0]"
                        )}
                      >
                        {row.serviceStatus.replace(/_/g, " ")}
                      </span>
                    </td>
                    <td className="p-3.5 whitespace-nowrap">
                      <span className="px-2 py-0.5 rounded-md bg-[#F7F8FA] border border-[#E6EAF0] text-[11px] font-semibold text-[#212E61]">
                        {row.agreementStatus.replace(/_/g, " ")}
                      </span>
                    </td>
                    <td className="p-3.5 whitespace-nowrap">
                      <span
                        className={cn(
                          "px-2.5 py-0.5 rounded-full border text-[11px] font-semibold",
                          row.billingStatus === "PAID" || row.billingStatus === "CREDIT_AVAILABLE"
                            ? "bg-[#D1FAE5] text-[#065F46] border-[#A7F3D0]"
                            : row.billingStatus === "OVERDUE"
                            ? "bg-[#FEE2E2] text-[#991B1B] border-[#FECACA]"
                            : "bg-[#FEF3C7] text-[#92400E] border-[#FDE68A]"
                        )}
                      >
                        {row.outstandingNgn > 0 ? formatNaira(row.outstandingNgn) : row.billingStatus.replace(/_/g, " ")}
                      </span>
                    </td>
                    <td className="p-3.5 text-[#667085] whitespace-nowrap">{row.registrationDate}</td>
                    <td className="p-3.5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <Button
                          size="sm"
                          onClick={() => {
                            setSelectedAccountKey(row.accountKey);
                            setProfileTab("OVERVIEW");
                          }}
                          className="h-8 px-3 rounded-lg bg-[#212E61] text-white text-[11px] font-semibold"
                        >
                          Open Profile
                        </Button>
                        {isSuper &&
                          (confirmDeleteId === row.accountKey ? (
                            <Button
                              size="sm"
                              disabled={savingAction}
                              onClick={() => handleDeleteClient(row)}
                              className="h-8 px-2.5 rounded-lg bg-[#991B1B] text-white text-[11px]"
                            >
                              Confirm
                            </Button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(row.accountKey)}
                              className="h-8 w-8 rounded-lg border border-[#FECACA] text-[#991B1B] hover:bg-[#FEE2E2] inline-flex items-center justify-center cursor-pointer"
                              aria-label={`Delete ${row.accountName}`}
                            >
                              <Trash2 size={13} />
                            </button>
                          ))}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* 5. Hospitalisation & Temporary Service Pause (Replaces Pulse Clause Trigger) */}
      <HospitalisationPauseSection
        user={user}
        isSuper={isSuper}
        clients={familyRows.flatMap((r) => r.beneficiaries.map((b) => ({ ...b, fullName: b.fullName })))}
        agreements={agreements}
        cases={hospitalisations}
        onRefresh={loadServerData}
      />

      {/* MODALS */}
      {showAddClientModal && (
        <div className="fixed inset-0 z-[120] bg-[#212E61]/50 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <form
            onSubmit={handleAddNewClient}
            className="bg-white rounded-2xl border border-[#E6EAF0] shadow-xl max-w-lg w-full p-6 sm:p-7 space-y-4 my-8"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-xl font-bold text-[#212E61]">Add New Client &amp; Family Account</h3>
              <button type="button" onClick={() => setShowAddClientModal(false)} className="w-8 h-8 rounded-lg hover:bg-[#F7F8FA] flex items-center justify-center cursor-pointer">
                <X size={18} />
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[#667085] mb-1">Primary Contact Name *</label>
                <input required type="text" value={newClientName} onChange={(e) => setNewClientName(e.target.value)} className="w-full h-10 px-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-sm" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#667085] mb-1">Email Address *</label>
                <input required type="email" value={newClientEmail} onChange={(e) => setNewClientEmail(e.target.value)} className="w-full h-10 px-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-sm" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#667085] mb-1">Phone Number</label>
                <input type="tel" value={newClientPhone} onChange={(e) => setNewClientPhone(e.target.value)} className="w-full h-10 px-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-sm" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#667085] mb-1">State</label>
                <input type="text" value={newClientState} onChange={(e) => setNewClientState(e.target.value)} className="w-full h-10 px-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-sm" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#667085] mb-1">Initial Care Recipient Name</label>
                <input type="text" value={newClientBeneficiaryName} onChange={(e) => setNewClientBeneficiaryName(e.target.value)} placeholder="Same as primary or loved one" className="w-full h-10 px-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-sm" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#667085] mb-1">Relationship</label>
                <input type="text" value={newClientRelationship} onChange={(e) => setNewClientRelationship(e.target.value)} className="w-full h-10 px-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-sm" />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-[#667085] mb-1">Care Service Plan</label>
                <select value={newClientTier} onChange={(e) => setNewClientTier(e.target.value)} className="w-full h-10 px-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-sm">
                  {SERVICE_TIERS.map((t) => <option key={t.id} value={t.id}>{t.code}: {t.shortName}</option>)}
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-[#667085] mb-1">Home Address</label>
                <input type="text" value={newClientAddress} onChange={(e) => setNewClientAddress(e.target.value)} className="w-full h-10 px-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-sm" />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setShowAddClientModal(false)} className="h-10 px-4 rounded-xl text-xs">Cancel</Button>
              <Button type="submit" disabled={savingAction} className="h-10 px-5 rounded-xl bg-[#212E61] text-white text-xs font-bold">
                {savingAction ? "Creating..." : "Create Client Account"}
              </Button>
            </div>
          </form>
        </div>
      )}

      {showAddBeneficiaryModal && (
        <div className="fixed inset-0 z-[120] bg-[#212E61]/50 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <form
            onSubmit={handleAddBeneficiary}
            className="bg-white rounded-2xl border border-[#E6EAF0] shadow-xl max-w-lg w-full p-6 sm:p-7 space-y-4 my-8"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-xl font-bold text-[#212E61]">Add Beneficiary to Family Account</h3>
              <button type="button" onClick={() => setShowAddBeneficiaryModal(false)} className="w-8 h-8 rounded-lg hover:bg-[#F7F8FA] flex items-center justify-center cursor-pointer">
                <X size={18} />
              </button>
            </div>
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-[#667085] mb-1">Client / Family Account *</label>
                <select required value={benFamilyUid} onChange={(e) => setBenFamilyUid(e.target.value)} className="w-full h-10 px-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-sm">
                  <option value="">Select client account...</option>
                  {familyRows.map((r) => <option key={r.accountKey} value={r.accountKey}>{r.accountName} ({r.accountRef})</option>)}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#667085] mb-1">Care Recipient Full Name *</label>
                <input required type="text" value={benFullName} onChange={(e) => setBenFullName(e.target.value)} className="w-full h-10 px-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-sm" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#667085] mb-1">Relationship</label>
                  <input type="text" value={benRelationship} onChange={(e) => setBenRelationship(e.target.value)} className="w-full h-10 px-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#667085] mb-1">Phone</label>
                  <input type="tel" value={benPhone} onChange={(e) => setBenPhone(e.target.value)} className="w-full h-10 px-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-sm" />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#667085] mb-1">Care Plan</label>
                <select value={benTier} onChange={(e) => setBenTier(e.target.value)} className="w-full h-10 px-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-sm">
                  {SERVICE_TIERS.map((t) => <option key={t.id} value={t.id}>{t.code}: {t.shortName}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#667085] mb-1">Address</label>
                <input type="text" value={benAddress} onChange={(e) => setBenAddress(e.target.value)} className="w-full h-10 px-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-sm" />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setShowAddBeneficiaryModal(false)} className="h-10 px-4 rounded-xl text-xs">Cancel</Button>
              <Button type="submit" disabled={savingAction} className="h-10 px-5 rounded-xl bg-[#212E61] text-white text-xs font-bold">
                {savingAction ? "Saving..." : "Save Beneficiary"}
              </Button>
            </div>
          </form>
        </div>
      )}

      {showCreateAgreementModal && (
        <div className="fixed inset-0 z-[120] bg-[#212E61]/50 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <form
            onSubmit={handleCreateAgreement}
            className="bg-white rounded-2xl border border-[#E6EAF0] shadow-xl max-w-lg w-full p-6 sm:p-7 space-y-4 my-8"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-xl font-bold text-[#212E61]">Create Service Agreement</h3>
              <button type="button" onClick={() => setShowCreateAgreementModal(false)} className="w-8 h-8 rounded-lg hover:bg-[#F7F8FA] flex items-center justify-center cursor-pointer">
                <X size={18} />
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-[#667085] mb-1">Client Account *</label>
                <select required value={agrClientId} onChange={(e) => setAgrClientId(e.target.value)} className="w-full h-10 px-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-sm">
                  <option value="">Select client...</option>
                  {familyRows.map((r) => <option key={r.accountKey} value={r.accountKey}>{r.accountName} ({r.accountRef})</option>)}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#667085] mb-1">Service Tier</label>
                <select value={agrTier} onChange={(e) => setAgrTier(e.target.value)} className="w-full h-10 px-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-sm">
                  {SERVICE_TIERS.map((t) => <option key={t.id} value={t.id}>{t.code}: {t.shortName}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#667085] mb-1">Billing Frequency</label>
                <input type="text" value={agrBillingFreq} onChange={(e) => setAgrBillingFreq(e.target.value)} className="w-full h-10 px-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-sm" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#667085] mb-1">Commencement Date</label>
                <input type="date" value={agrEffectiveDate} onChange={(e) => setAgrEffectiveDate(e.target.value)} className="w-full h-10 px-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-sm" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#667085] mb-1">Renewal / Expiry Date</label>
                <input type="date" value={agrExpiryDate} onChange={(e) => setAgrExpiryDate(e.target.value)} className="w-full h-10 px-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-sm" />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-[#667085] mb-1">Payment Terms</label>
                <input type="text" value={agrPaymentTerms} onChange={(e) => setAgrPaymentTerms(e.target.value)} className="w-full h-10 px-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-sm" />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-[#667085] mb-1">Retainer Provisions (Contractual)</label>
                <textarea rows={2} value={agrRetainerNote} onChange={(e) => setAgrRetainerNote(e.target.value)} className="w-full p-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-sm" />
              </div>
              <div className="sm:col-span-2 flex flex-wrap gap-4 text-xs">
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" checked={agrClientSigned} onChange={(e) => setAgrClientSigned(e.target.checked)} />
                  <span>Client Signature Recorded</span>
                </label>
                {isSuper && (
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input type="checkbox" checked={agrSuperSigned} onChange={(e) => setAgrSuperSigned(e.target.checked)} />
                    <span>Super Admin Countersign Now</span>
                  </label>
                )}
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setShowCreateAgreementModal(false)} className="h-10 px-4 rounded-xl text-xs">Cancel</Button>
              <Button type="submit" disabled={savingAction} className="h-10 px-5 rounded-xl bg-[#212E61] text-white text-xs font-bold">
                {savingAction ? "Saving..." : "Save Agreement"}
              </Button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
