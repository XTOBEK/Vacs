import { useEffect, useMemo, useState, type FormEvent } from "react";
import {
  Users,
  Plus,
  Download,
  FileSignature,
  Search,
  CheckCircle2,
  AlertTriangle,
  Clock,
  PauseCircle,
  PlayCircle,
  X,
  ShieldCheck,
  Wallet,
  Calendar,
  FileText,
  UserPlus,
} from "lucide-react";
import {
  addDoc,
  collection,
  onSnapshot,
  query,
  where,
} from "firebase/firestore";
import { auth, db } from "../../lib/firebase";
import { Button } from "../ui/Button";
import { cn } from "../../lib/utils";
import { getAuthenticatedHeaders, resolveCanonicalRole } from "../../lib/rbac";
import { safeParseJson } from "../../lib/safeJson";

type ClientFilterKey =
  | "ALL"
  | "ACTIVE"
  | "PENDING_ONBOARDING"
  | "ACTIVE_SERVICES"
  | "PAUSED"
  | "COMPLETED"
  | "INACTIVE"
  | "AGREEMENT_EXPIRING"
  | "OUTSTANDING_BALANCE";

const FILTER_OPTIONS: { key: ClientFilterKey; label: string }[] = [
  { key: "ALL", label: "All Accounts" },
  { key: "ACTIVE", label: "Active Clients" },
  { key: "PENDING_ONBOARDING", label: "Pending Onboarding" },
  { key: "ACTIVE_SERVICES", label: "Active Care Services" },
  { key: "PAUSED", label: "Temporarily Paused" },
  { key: "COMPLETED", label: "Completed Services" },
  { key: "INACTIVE", label: "Inactive Accounts" },
  { key: "AGREEMENT_EXPIRING", label: "Agreement Expiring" },
  { key: "OUTSTANDING_BALANCE", label: "Outstanding Balances" },
];

export default function ClientsFamiliesConsole({ user }: { user?: any }) {
  const canonicalRole = resolveCanonicalRole(user);
  const roleHeader =
    canonicalRole === "SUPER_ADMIN"
      ? "SUPERADMIN"
      : canonicalRole === "HR"
      ? "HR"
      : "ADMIN";

  const [clients, setClients] = useState<any[]>([]);
  const [beneficiaries, setBeneficiaries] = useState<any[]>([]);
  const [agreements, setAgreements] = useState<any[]>([]);
  const [shifts, setShifts] = useState<any[]>([]);
  const [invoices, setInvoices] = useState<any[]>([]);
  const [documents, setDocuments] = useState<any[]>([]);
  const [hospCases, setHospCases] = useState<any[]>([]);

  const [search, setSearch] = useState("");
  const [activeFilter, setActiveFilter] = useState<ClientFilterKey>("ALL");
  const [selectedClientId, setSelectedClientId] = useState<string>("");
  const [profileTab, setProfileTab] = useState<
    "overview" | "beneficiaries" | "agreement" | "care_team" | "schedule" | "billing" | "documents"
  >("overview");
  const [modal, setModal] = useState<null | "client" | "beneficiary" | "agreement" | "pause">(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [clientForm, setClientForm] = useState({
    fullName: "",
    email: "",
    phone: "",
    address: "",
    branchId: "owerri",
    accountType: "FAMILY_CARE_MANAGER",
  });
  const [benForm, setBenForm] = useState({
    familyManagerUid: "",
    fullName: "",
    relationship: "Parent",
    address: "",
    serviceTier: "TIER_1",
  });
  const [agreementForm, setAgreementForm] = useState({
    clientId: "",
    title: "Home Care Service Agreement",
    serviceTier: "TIER_1",
    monthlyAmountNgn: "250000",
    startDate: new Date().toISOString().slice(0, 10),
    endDate: "",
  });
  const [pauseForm, setPauseForm] = useState({
    admissionDate: new Date().toISOString().slice(0, 10),
    remainingContractValueNgn: "",
    caregiverRetentionPct: "25",
    notes: "",
  });

  useEffect(() => {
    const unsubUsers = onSnapshot(
      query(
        collection(db, "users"),
        where("role", "in", ["CLIENT", "PATIENT", "FAMILY_CARE_MANAGER", "CARE_RECIPIENT"])
      ),
      (snap) => {
        const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        setClients(list);
      },
      () => {}
    );
    const unsubBen = onSnapshot(collection(db, "beneficiaries"), (s) =>
      setBeneficiaries(s.docs.map((d) => ({ id: d.id, ...d.data() })))
    );
    const unsubAgr = onSnapshot(collection(db, "client_agreements"), (s) =>
      setAgreements(s.docs.map((d) => ({ id: d.id, ...d.data() })))
    );
    const unsubShifts = onSnapshot(collection(db, "shifts"), (s) =>
      setShifts(s.docs.map((d) => ({ id: d.id, ...d.data() })))
    );
    const unsubInv = onSnapshot(
      collection(db, "invoices"),
      (s) => setInvoices(s.docs.map((d) => ({ id: d.id, ...d.data() }))),
      () => {}
    );
    const unsubDocs = onSnapshot(
      collection(db, "client_documents"),
      (s) => setDocuments(s.docs.map((d) => ({ id: d.id, ...d.data() }))),
      () => {}
    );
    const unsubHosp = onSnapshot(
      collection(db, "hospitalisation_cases"),
      (s) => setHospCases(s.docs.map((d) => ({ id: d.id, ...d.data() }))),
      () => {}
    );

    return () => {
      unsubUsers();
      unsubBen();
      unsubAgr();
      unsubShifts();
      unsubInv();
      unsubDocs();
      unsubHosp();
    };
  }, []);

  const enrichedClients = useMemo(() => {
    const now = Date.now();
    const thirtyDaysMs = 30 * 24 * 60 * 60 * 1000;
    return clients.map((c) => {
      const uid = c.uid || c.id;
      const clientBens = beneficiaries.filter((b) => b.familyManagerUid === uid || b.careRecipientUid === uid);
      const clientAgrs = agreements.filter((a) => a.clientId === uid);
      const activeAgr = clientAgrs.find((a) => String(a.status || "").toUpperCase() === "ACTIVE") || clientAgrs[0] || null;
      const clientShifts = shifts.filter((s) => s.clientId === uid);
      const ongoingShift = clientShifts.find((s) => s.status === "ONGOING");
      const clientInvs = invoices.filter((i) => i.clientId === uid);
      const outstanding = clientInvs
        .filter((i) => ["PENDING", "GRACE_PERIOD", "OVERDUE_SUSPENDED", "PARTIAL"].includes(String(i.status || "").toUpperCase()))
        .reduce((sum, i) => sum + Number(i.amount || i.totalAmount || 0), 0);
      const clientCases = hospCases.filter((h) => h.clientId === uid);
      const pausedCase = clientCases.find((h) => h.caseStatus !== "RESUMED");
      const expiringSoon = Boolean(
        activeAgr?.endDate &&
          Date.parse(activeAgr.endDate) > now &&
          Date.parse(activeAgr.endDate) - now < thirtyDaysMs
      );
      const status = pausedCase
        ? "PAUSED"
        : String(c.status || "ACTIVE").toUpperCase();

      return {
        ...c,
        uid,
        accountRef: c.accountRef || `VACS-${String(uid).slice(-6).toUpperCase()}`,
        accountType: c.role === "PATIENT" || c.role === "CARE_RECIPIENT" ? "Care Recipient" : "Family Care Manager",
        beneficiaries: clientBens,
        beneficiaryCount: clientBens.length,
        agreements: clientAgrs,
        activeAgreement: activeAgr,
        agreementStatus: activeAgr ? String(activeAgr.status || "ACTIVE") : "NONE",
        serviceStatus: ongoingShift ? "ACTIVE_SERVICE" : clientShifts.some((s) => s.status === "COMPLETED") ? "COMPLETED" : "SCHEDULED",
        caregiverName: ongoingShift?.caregiverName || c.assignedCaregiverName || "Unassigned",
        shifts: clientShifts,
        invoices: clientInvs,
        outstandingBalance: outstanding,
        expiringSoon,
        pausedCase,
        cases: clientCases,
        docs: documents.filter((d) => d.ownerUid === uid || d.clientId === uid),
        displayStatus: status,
        needsAttention: Boolean(pausedCase || outstanding > 0 || expiringSoon || status === "PENDING"),
      };
    });
  }, [clients, beneficiaries, agreements, shifts, invoices, hospCases, documents]);

  const kpis = useMemo(() => {
    return {
      totalAccounts: enrichedClients.length,
      activeRecipients: beneficiaries.filter((b) => String(b.status || "ACTIVE").includes("ACTIVE")).length,
      activeAgreements: agreements.filter((a) => String(a.status || "").toUpperCase() === "ACTIVE").length,
      pendingOnboarding: enrichedClients.filter((c) => c.displayStatus.includes("PENDING")).length,
      activeServices: enrichedClients.filter((c) => c.serviceStatus === "ACTIVE_SERVICE").length,
      attention: enrichedClients.filter((c) => c.needsAttention).length,
    };
  }, [enrichedClients, beneficiaries, agreements]);

  const filteredClients = useMemo(() => {
    const q = search.trim().toLowerCase();
    return enrichedClients.filter((c) => {
      if (q) {
        const hay = `${c.fullName || ""} ${c.email || ""} ${c.phone || ""} ${c.accountRef} ${c.branchId || ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      switch (activeFilter) {
        case "ACTIVE":
          return c.displayStatus === "ACTIVE" || c.displayStatus === "APPROVED";
        case "PENDING_ONBOARDING":
          return c.displayStatus.includes("PENDING");
        case "ACTIVE_SERVICES":
          return c.serviceStatus === "ACTIVE_SERVICE";
        case "PAUSED":
          return c.displayStatus === "PAUSED";
        case "COMPLETED":
          return c.serviceStatus === "COMPLETED";
        case "INACTIVE":
          return c.displayStatus === "INACTIVE" || c.displayStatus === "SUSPENDED";
        case "AGREEMENT_EXPIRING":
          return c.expiringSoon;
        case "OUTSTANDING_BALANCE":
          return c.outstandingBalance > 0;
        default:
          return true;
      }
    });
  }, [enrichedClients, search, activeFilter]);

  const selectedClient =
    enrichedClients.find((c) => c.uid === selectedClientId) || null;

  const handleExportCsv = () => {
    const headers = [
      "Account Ref",
      "Client Name",
      "Account Type",
      "Email",
      "Phone",
      "Branch",
      "Beneficiaries",
      "Agreement Status",
      "Caregiver",
      "Service Status",
      "Outstanding NGN",
      "Status",
    ];
    const rows = filteredClients.map((c) => [
      c.accountRef,
      c.fullName || "",
      c.accountType,
      c.email || "",
      c.phone || "",
      c.branchId || "owerri",
      c.beneficiaryCount,
      c.agreementStatus,
      c.caregiverName,
      c.serviceStatus,
      c.outstandingBalance,
      c.displayStatus,
    ]);
    const csv = [headers, ...rows]
      .map((r) => r.map((v) => `"${String(v ?? "").replace(/"/g, '""')}"`).join(","))
      .join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `vacs-clients-export-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleCreateClient = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setNotice(null);
    try {
      await addDoc(collection(db, "users"), {
        fullName: clientForm.fullName.trim(),
        email: clientForm.email.trim().toLowerCase(),
        phone: clientForm.phone.trim(),
        address: clientForm.address.trim(),
        branchId: clientForm.branchId,
        role: clientForm.accountType,
        subRole: clientForm.accountType,
        status: "PENDING_ONBOARDING",
        accountRef: `VACS-${Date.now().toString().slice(-6)}`,
        createdAt: new Date().toISOString(),
      });
      setModal(null);
      setClientForm({ fullName: "", email: "", phone: "", address: "", branchId: "owerri", accountType: "FAMILY_CARE_MANAGER" });
      setNotice("New client account created.");
    } catch (err: any) {
      setNotice(err?.message || "Could not create client account.");
    } finally {
      setBusy(false);
    }
  };

  const handleCreateBeneficiary = async (e: FormEvent) => {
    e.preventDefault();
    const targetOwner = benForm.familyManagerUid || selectedClient?.uid || auth.currentUser?.uid;
    if (!targetOwner) return;
    setBusy(true);
    setNotice(null);
    try {
      await addDoc(collection(db, "beneficiaries"), {
        fullName: benForm.fullName.trim(),
        relationship: benForm.relationship,
        address: benForm.address.trim(),
        serviceTier: benForm.serviceTier,
        status: "ACTIVE_CARE",
        familyManagerUid: targetOwner,
        authorizedUids: [targetOwner],
        branchId: selectedClient?.branchId || "owerri",
        accountRef: `VACS-BEN-${Date.now().toString().slice(-6)}`,
        createdAtIso: new Date().toISOString(),
      });
      setModal(null);
      setBenForm({ familyManagerUid: "", fullName: "", relationship: "Parent", address: "", serviceTier: "TIER_1" });
      setNotice("Beneficiary added to client account.");
    } catch (err: any) {
      setNotice(err?.message || "Could not add beneficiary.");
    } finally {
      setBusy(false);
    }
  };

  const handleCreateAgreement = async (e: FormEvent) => {
    e.preventDefault();
    const clientId = agreementForm.clientId || selectedClient?.uid;
    if (!clientId) return;
    setBusy(true);
    setNotice(null);
    try {
      await addDoc(collection(db, "client_agreements"), {
        clientId,
        title: agreementForm.title.trim(),
        serviceTier: agreementForm.serviceTier,
        monthlyAmountNgn: Number(agreementForm.monthlyAmountNgn || 0),
        startDate: agreementForm.startDate,
        endDate: agreementForm.endDate || null,
        status: "ACTIVE",
        createdAtIso: new Date().toISOString(),
      });
      setModal(null);
      setNotice("Service agreement created.");
    } catch (err: any) {
      setNotice(err?.message || "Could not create service agreement.");
    } finally {
      setBusy(false);
    }
  };

  const handleRecordPause = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedClient) return;
    setBusy(true);
    setNotice(null);
    try {
      const authHeaders = await getAuthenticatedHeaders();
      const res = await fetch("/api/hospitalisation-cases", {
        method: "POST",
        headers: {
          ...authHeaders,
          "x-vacs-role": roleHeader,
        },
        body: JSON.stringify({
          clientId: selectedClient.uid,
          clientName: selectedClient.fullName || selectedClient.email,
          agreementId: selectedClient.activeAgreement?.id || "",
          admissionDate: pauseForm.admissionDate,
          remainingContractValueNgn: Number(pauseForm.remainingContractValueNgn || 0),
          caregiverRetentionPct: Number(pauseForm.caregiverRetentionPct || 25),
          notes: pauseForm.notes,
          actorName: user?.fullName || user?.email || roleHeader,
        }),
      });
      const data = await safeParseJson(res);
      if (!res.ok) throw new Error(data.error || "Could not record pause case.");
      setModal(null);
      setPauseForm({ admissionDate: new Date().toISOString().slice(0, 10), remainingContractValueNgn: "", caregiverRetentionPct: "25", notes: "" });
      setNotice("Temporary pause recorded. Calculations require verification and approval before any payout or refund.");
    } catch (err: any) {
      setNotice(err?.message || "Could not record pause case.");
    } finally {
      setBusy(false);
    }
  };

  const handlePauseAction = async (caseId: string, action: string) => {
    setBusy(true);
    setNotice(null);
    try {
      const authHeaders = await getAuthenticatedHeaders();
      const res = await fetch(`/api/hospitalisation-cases/${encodeURIComponent(caseId)}/action`, {
        method: "POST",
        headers: {
          ...authHeaders,
          "x-vacs-role": roleHeader,
        },
        body: JSON.stringify({
          action,
          actorName: user?.fullName || user?.email || roleHeader,
        }),
      });
      const data = await safeParseJson(res);
      if (!res.ok) throw new Error(data.error || "Action failed.");
      setNotice(`Case updated: ${data.payoutStatus} / ${data.caseStatus}`);
    } catch (err: any) {
      setNotice(err?.message || "Could not update case.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6 font-sans">
      {/* Header */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#212E61] tracking-tight">
            Clients &amp; Families
          </h1>
          <p className="text-sm text-[#667085] mt-1">
            Manage client accounts, beneficiaries, service agreements, and temporary care pauses.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <Button onClick={() => setModal("client")} className="bg-[#212E61] hover:bg-[#18224A] text-white">
            <UserPlus size={15} />
            <span>Add New Client</span>
          </Button>
          <Button
            variant="outline"
            onClick={() => {
              setBenForm((f) => ({ ...f, familyManagerUid: selectedClient?.uid || "" }));
              setModal("beneficiary");
            }}
            className="border-[#212E61]/20 text-[#212E61]"
          >
            <Plus size={15} />
            <span>Add Beneficiary</span>
          </Button>
          <Button
            variant="outline"
            onClick={() => {
              setAgreementForm((f) => ({ ...f, clientId: selectedClient?.uid || "" }));
              setModal("agreement");
            }}
            className="border-[#CEA663] text-[#86602B] hover:bg-[#F7F0E4]"
          >
            <FileSignature size={15} />
            <span>Create Service Agreement</span>
          </Button>
          <Button variant="outline" onClick={handleExportCsv} className="border-[#E6EAF0] text-[#475569]">
            <Download size={15} />
            <span>Export Client Records</span>
          </Button>
        </div>
      </div>

      {notice && (
        <div className="p-3.5 rounded-xl bg-[#F7F0E4] border border-[#CEA663]/50 text-sm text-[#86602B] font-medium flex items-center justify-between gap-3">
          <span>{notice}</span>
          <button onClick={() => setNotice(null)} className="p-1 hover:bg-black/5 rounded-lg">
            <X size={14} />
          </button>
        </div>
      )}

      {/* 6 Clickable KPI Cards */}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
        {[
          { label: "Total Client Accounts", value: kpis.totalAccounts, filter: "ALL" as ClientFilterKey, icon: Users },
          { label: "Active Care Recipients", value: kpis.activeRecipients, filter: "ACTIVE" as ClientFilterKey, icon: ShieldCheck },
          { label: "Active Service Agreements", value: kpis.activeAgreements, filter: "ALL" as ClientFilterKey, icon: FileSignature },
          { label: "Pending Onboarding", value: kpis.pendingOnboarding, filter: "PENDING_ONBOARDING" as ClientFilterKey, icon: Clock },
          { label: "Active Care Services", value: kpis.activeServices, filter: "ACTIVE_SERVICES" as ClientFilterKey, icon: CheckCircle2 },
          { label: "Accounts Requiring Attention", value: kpis.attention, filter: "OUTSTANDING_BALANCE" as ClientFilterKey, icon: AlertTriangle },
        ].map((card) => {
          const Icon = card.icon;
          const active = activeFilter === card.filter && card.label !== "Active Service Agreements";
          return (
            <button
              key={card.label}
              type="button"
              onClick={() => setActiveFilter(card.filter)}
              className={cn(
                "text-left bg-white rounded-2xl p-4 border transition-all space-y-1.5",
                active
                  ? "border-[#CEA663] ring-2 ring-[#CEA663]/20"
                  : "border-[#E6EAF0] hover:border-[#212E61]/30"
              )}
            >
              <div className="flex items-center justify-between">
                <Icon size={16} className={card.label.includes("Attention") ? "text-[#B45309]" : "text-[#212E61]"} />
              </div>
              <p className="text-2xl font-bold text-[#212E61] tabular-nums">{card.value}</p>
              <p className="text-[11px] font-semibold text-[#667085] leading-snug">{card.label}</p>
            </button>
          );
        })}
      </div>

      {/* Search + 8 Filters */}
      <div className="bg-white border border-[#E6EAF0] rounded-2xl p-4 space-y-3">
        <div className="relative">
          <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#667085]" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by client name, email, phone, account ref, or branch..."
            className="w-full h-11 pl-10 pr-4 rounded-xl border border-[#E6EAF0] text-sm focus:outline-none focus:border-[#212E61]"
          />
        </div>
        <div className="flex flex-wrap gap-2">
          {FILTER_OPTIONS.map((f) => (
            <button
              key={f.key}
              type="button"
              onClick={() => setActiveFilter(f.key)}
              className={cn(
                "px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors border",
                activeFilter === f.key
                  ? "bg-[#212E61] text-white border-[#212E61]"
                  : "bg-[#F7F8FA] text-[#475569] border-[#E6EAF0] hover:bg-white"
              )}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {/* 13-Column Client Registry Table */}
      <div className="bg-white border border-[#E6EAF0] rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs min-w-[1100px]">
            <thead className="bg-[#F7F8FA] border-b border-[#E6EAF0] text-[#475569] font-bold uppercase tracking-wider text-[10px]">
              <tr>
                <th className="py-3.5 px-4">Ref</th>
                <th className="py-3.5 px-4">Client Name</th>
                <th className="py-3.5 px-4">Account Type</th>
                <th className="py-3.5 px-4">Email</th>
                <th className="py-3.5 px-4">Phone</th>
                <th className="py-3.5 px-4">Branch</th>
                <th className="py-3.5 px-4">Beneficiaries</th>
                <th className="py-3.5 px-4">Agreement</th>
                <th className="py-3.5 px-4">Caregiver</th>
                <th className="py-3.5 px-4">Service</th>
                <th className="py-3.5 px-4">Balance</th>
                <th className="py-3.5 px-4">Status</th>
                <th className="py-3.5 px-4">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E6EAF0]">
              {filteredClients.length === 0 ? (
                <tr>
                  <td colSpan={13} className="py-12 text-center text-sm text-[#667085]">
                    No client accounts match this filter yet.
                  </td>
                </tr>
              ) : (
                filteredClients.map((c) => (
                  <tr
                    key={c.uid}
                    onClick={() => setSelectedClientId(c.uid)}
                    className={cn(
                      "cursor-pointer transition-colors hover:bg-[#F7F8FA]",
                      selectedClientId === c.uid && "bg-[#F7F0E4]/40"
                    )}
                  >
                    <td className="py-3.5 px-4 font-bold text-[#212E61] whitespace-nowrap">{c.accountRef}</td>
                    <td className="py-3.5 px-4 font-bold text-[#212E61] whitespace-nowrap">{c.fullName || "Unnamed Client"}</td>
                    <td className="py-3.5 px-4 text-[#475569] whitespace-nowrap">{c.accountType}</td>
                    <td className="py-3.5 px-4 text-[#475569]">{c.email || "—"}</td>
                    <td className="py-3.5 px-4 text-[#475569] whitespace-nowrap">{c.phone || "—"}</td>
                    <td className="py-3.5 px-4 capitalize text-[#475569]">{c.branchId || "owerri"}</td>
                    <td className="py-3.5 px-4 font-bold text-[#212E61] text-center">{c.beneficiaryCount}</td>
                    <td className="py-3.5 px-4">
                      <span
                        className={cn(
                          "px-2 py-0.5 rounded-full text-[10px] font-bold whitespace-nowrap",
                          c.agreementStatus === "ACTIVE"
                            ? "bg-[#D1FAE5] text-[#065F46]"
                            : "bg-[#F7F8FA] text-[#667085]"
                        )}
                      >
                        {c.agreementStatus}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-[#475569] whitespace-nowrap">{c.caregiverName}</td>
                    <td className="py-3.5 px-4 text-[#475569] whitespace-nowrap">{c.serviceStatus.replace(/_/g, " ")}</td>
                    <td className="py-3.5 px-4 font-bold text-[#212E61] tabular-nums whitespace-nowrap">
                      ₦{c.outstandingBalance.toLocaleString("en-NG")}
                    </td>
                    <td className="py-3.5 px-4">
                      <span
                        className={cn(
                          "px-2 py-0.5 rounded-full text-[10px] font-bold whitespace-nowrap",
                          c.displayStatus === "PAUSED"
                            ? "bg-[#FEF3C7] text-[#92400E]"
                            : c.displayStatus.includes("PENDING")
                            ? "bg-[#E0F2FE] text-[#075985]"
                            : "bg-[#D1FAE5] text-[#065F46]"
                        )}
                      >
                        {c.displayStatus.replace(/_/g, " ")}
                      </span>
                    </td>
                    <td className="py-3.5 px-4">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedClientId(c.uid);
                        }}
                        className="text-[#86602B] font-bold hover:underline whitespace-nowrap"
                      >
                        View Profile
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Tabbed Client Profile Drawer / Panel */}
      {selectedClient && (
        <div className="bg-white border border-[#E6EAF0] rounded-2xl p-6 space-y-5 shadow-xs">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#E6EAF0] pb-4">
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-xl font-bold text-[#212E61]">{selectedClient.fullName || selectedClient.email}</h2>
                <span className="px-2.5 py-0.5 rounded-full bg-[#F7F0E4] text-[#86602B] text-[11px] font-bold">
                  {selectedClient.accountRef}
                </span>
              </div>
              <p className="text-xs text-[#667085] mt-1">
                {selectedClient.accountType} • {selectedClient.email || "No email"} • {selectedClient.phone || "No phone"}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="outline"
                onClick={() => setModal("pause")}
                className="border-[#B45309]/40 text-[#92400E] hover:bg-[#FEF3C7]/40"
              >
                <PauseCircle size={15} />
                <span>Record Hospital Pause</span>
              </Button>
              <button
                onClick={() => setSelectedClientId("")}
                className="p-2 rounded-xl hover:bg-[#F7F8FA] text-[#667085]"
              >
                <X size={18} />
              </button>
            </div>
          </div>

          <div className="flex flex-wrap gap-2 border-b border-[#E6EAF0] pb-3">
            {[
              { id: "overview", label: "Overview" },
              { id: "beneficiaries", label: "Family & Beneficiaries" },
              { id: "agreement", label: "Service Agreement" },
              { id: "care_team", label: "Care Team" },
              { id: "schedule", label: "Care Schedule" },
              { id: "billing", label: "Billing & Payments" },
              { id: "documents", label: "Documents & History" },
            ].map((t) => (
              <button
                key={t.id}
                onClick={() => setProfileTab(t.id as any)}
                className={cn(
                  "px-3.5 py-2 rounded-xl text-xs font-bold transition-colors",
                  profileTab === t.id
                    ? "bg-[#212E61] text-white"
                    : "bg-[#F7F8FA] text-[#475569] hover:text-[#212E61]"
                )}
              >
                {t.label}
              </button>
            ))}
          </div>

          {profileTab === "overview" && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <div className="p-4 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0]">
                  <p className="text-[11px] font-semibold text-[#667085]">Status</p>
                  <p className="text-sm font-bold text-[#212E61] mt-1">{selectedClient.displayStatus.replace(/_/g, " ")}</p>
                </div>
                <div className="p-4 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0]">
                  <p className="text-[11px] font-semibold text-[#667085]">Beneficiaries</p>
                  <p className="text-sm font-bold text-[#212E61] mt-1">{selectedClient.beneficiaryCount}</p>
                </div>
                <div className="p-4 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0]">
                  <p className="text-[11px] font-semibold text-[#667085]">Outstanding Balance</p>
                  <p className="text-sm font-bold text-[#212E61] mt-1 tabular-nums">
                    ₦{selectedClient.outstandingBalance.toLocaleString("en-NG")}
                  </p>
                </div>
                <div className="p-4 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0]">
                  <p className="text-[11px] font-semibold text-[#667085]">Branch</p>
                  <p className="text-sm font-bold text-[#212E61] mt-1 capitalize">{selectedClient.branchId || "owerri"}</p>
                </div>
              </div>

              {/* Hospitalisation & Temporary Service Pause Cases */}
              <div className="border border-[#E6EAF0] rounded-2xl p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-[#212E61] flex items-center gap-2">
                    <PauseCircle size={16} className="text-[#86602B]" />
                    <span>Hospitalisation &amp; Temporary Service Pause Cases ({selectedClient.cases.length})</span>
                  </h3>
                </div>
                {selectedClient.cases.length === 0 ? (
                  <p className="text-xs text-[#667085]">
                    No temporary pauses recorded. Contractual calculations (default 25% caregiver retention / 75% client credit) always require verification and approval before any payout or refund.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {selectedClient.cases.map((hc: any) => (
                      <div key={hc.id} className="p-4 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <p className="text-sm font-bold text-[#212E61]">
                              Pause since {hc.admissionDate}
                            </p>
                            <p className="text-xs text-[#667085]">
                              Remaining Value: ₦{Number(hc.remainingContractValueNgn || 0).toLocaleString("en-NG")} • Caregiver Retention ({hc.caregiverRetentionPct}%): ₦{Number(hc.caregiverRetentionNgn || 0).toLocaleString("en-NG")} • Client Credit ({hc.clientCreditPct}%): ₦{Number(hc.clientCreditNgn || 0).toLocaleString("en-NG")}
                            </p>
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            <span className="px-2 py-0.5 rounded-full bg-[#FEF3C7] text-[#92400E] text-[10px] font-bold">
                              {hc.payoutStatus}
                            </span>
                            <span className="px-2 py-0.5 rounded-full bg-[#E0F2FE] text-[#075985] text-[10px] font-bold">
                              {hc.creditStatus}
                            </span>
                            <span className="px-2 py-0.5 rounded-full bg-[#D1FAE5] text-[#065F46] text-[10px] font-bold">
                              {hc.caseStatus}
                            </span>
                          </div>
                        </div>
                        <div className="flex flex-wrap gap-2">
                          {hc.payoutStatus === "CALCULATED" && (
                            <Button size="sm" variant="outline" disabled={busy} onClick={() => handlePauseAction(hc.id, "SUBMIT_FOR_APPROVAL")}>
                              Verify &amp; Submit
                            </Button>
                          )}
                          {hc.payoutStatus === "PENDING_APPROVAL" && (
                            <Button size="sm" disabled={busy} onClick={() => handlePauseAction(hc.id, "APPROVE")} className="bg-[#212E61] text-white">
                              Approve Split
                            </Button>
                          )}
                          {hc.payoutStatus === "APPROVED" && (
                            <Button size="sm" disabled={busy} onClick={() => handlePauseAction(hc.id, "MARK_PAYMENT_COMPLETED")} className="bg-[#065F46] text-white">
                              Mark Payment Completed
                            </Button>
                          )}
                          {hc.creditStatus === "CLIENT_CREDIT_AVAILABLE" && (
                            <Button size="sm" variant="outline" disabled={busy} onClick={() => handlePauseAction(hc.id, "REQUEST_REFUND")}>
                              Request Refund
                            </Button>
                          )}
                          {hc.creditStatus === "REFUND_REQUESTED" && (
                            <Button size="sm" variant="outline" disabled={busy} onClick={() => handlePauseAction(hc.id, "COMPLETE_REFUND")}>
                              Mark Refund Completed
                            </Button>
                          )}
                          {hc.caseStatus !== "RESUMED" && (
                            <Button size="sm" variant="outline" disabled={busy} onClick={() => handlePauseAction(hc.id, "RESUME_SERVICE")}>
                              <PlayCircle size={13} />
                              <span>Resume Service</span>
                            </Button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {profileTab === "beneficiaries" && (
            <div className="space-y-3">
              {selectedClient.beneficiaries.length === 0 ? (
                <p className="text-sm text-[#667085] py-4">No beneficiaries linked to this account yet.</p>
              ) : (
                selectedClient.beneficiaries.map((b: any) => (
                  <div key={b.id} className="p-4 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] flex items-center justify-between">
                    <div>
                      <p className="text-sm font-bold text-[#212E61]">{b.fullName}</p>
                      <p className="text-xs text-[#667085]">{b.relationship || "Beneficiary"} • {b.address || "—"}</p>
                    </div>
                    <span className="px-2.5 py-1 rounded-full bg-[#D1FAE5] text-[#065F46] text-[10px] font-bold">
                      {b.status || "ACTIVE"}
                    </span>
                  </div>
                ))
              )}
            </div>
          )}

          {profileTab === "agreement" && (
            <div className="space-y-3">
              {selectedClient.agreements.length === 0 ? (
                <p className="text-sm text-[#667085] py-4">No service agreements recorded yet.</p>
              ) : (
                selectedClient.agreements.map((a: any) => (
                  <div key={a.id} className="p-4 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] flex items-center justify-between gap-4">
                    <div>
                      <p className="text-sm font-bold text-[#212E61]">{a.title || "Service Agreement"}</p>
                      <p className="text-xs text-[#667085]">
                        Tier: {a.serviceTier || "TIER_1"} • ₦{Number(a.monthlyAmountNgn || 0).toLocaleString("en-NG")}/mo • {a.startDate || "—"} to {a.endDate || "Ongoing"}
                      </p>
                    </div>
                    <span className="px-2.5 py-1 rounded-full bg-[#D1FAE5] text-[#065F46] text-[10px] font-bold">
                      {a.status || "ACTIVE"}
                    </span>
                  </div>
                ))
              )}
            </div>
          )}

          {profileTab === "care_team" && (
            <div className="p-4 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] text-sm text-[#263044]">
              Primary Assigned Caregiver: <span className="font-bold text-[#212E61]">{selectedClient.caregiverName}</span>
            </div>
          )}

          {profileTab === "schedule" && (
            <div className="space-y-2.5">
              {selectedClient.shifts.length === 0 ? (
                <p className="text-sm text-[#667085] py-4 flex items-center gap-2">
                  <Calendar size={16} /> No shifts scheduled yet.
                </p>
              ) : (
                selectedClient.shifts.slice(0, 10).map((s: any) => (
                  <div key={s.id} className="p-3.5 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] flex items-center justify-between text-xs">
                    <span className="font-bold text-[#212E61]">{s.shiftDate || s.startTime || s.id}</span>
                    <span className="text-[#475569]">{s.caregiverName || "Caregiver"}</span>
                    <span className="font-bold text-[#065F46]">{s.status}</span>
                  </div>
                ))
              )}
            </div>
          )}

          {profileTab === "billing" && (
            <div className="space-y-2.5">
              {selectedClient.invoices.length === 0 ? (
                <p className="text-sm text-[#667085] py-4 flex items-center gap-2">
                  <Wallet size={16} /> No invoices recorded for this account.
                </p>
              ) : (
                selectedClient.invoices.map((i: any) => (
                  <div key={i.id} className="p-3.5 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] flex items-center justify-between text-xs">
                    <span className="font-bold text-[#212E61]">{i.invoiceNumber || i.id}</span>
                    <span className="font-bold tabular-nums">₦{Number(i.amount || i.totalAmount || 0).toLocaleString("en-NG")}</span>
                    <span className="font-bold text-[#86602B]">{i.status}</span>
                  </div>
                ))
              )}
            </div>
          )}

          {profileTab === "documents" && (
            <div className="space-y-2.5">
              {selectedClient.docs.length === 0 ? (
                <p className="text-sm text-[#667085] py-4 flex items-center gap-2">
                  <FileText size={16} /> No uploaded documents yet.
                </p>
              ) : (
                selectedClient.docs.map((d: any) => (
                  <div key={d.id} className="p-3.5 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] flex items-center justify-between text-xs">
                    <span className="font-bold text-[#212E61]">{d.title || "Document"}</span>
                    <span className="text-[#667085]">{d.category || "Record"}</span>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      )}

      {/* Action Modals */}
      {modal && (
        <div className="fixed inset-0 z-50 bg-[#0F172A]/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-[#E6EAF0] w-full max-w-lg p-6 space-y-5 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-[#212E61]">
                {modal === "client"
                  ? "Add New Client"
                  : modal === "beneficiary"
                  ? "Add Beneficiary"
                  : modal === "agreement"
                  ? "Create Service Agreement"
                  : "Record Hospitalisation / Temporary Pause"}
              </h3>
              <button onClick={() => setModal(null)} className="p-2 hover:bg-[#F7F8FA] rounded-xl">
                <X size={18} />
              </button>
            </div>

            {modal === "client" && (
              <form onSubmit={handleCreateClient} className="space-y-3.5">
                <input required placeholder="Full Name" value={clientForm.fullName} onChange={(e) => setClientForm({ ...clientForm, fullName: e.target.value })} className="w-full h-11 px-3.5 rounded-xl border border-[#E6EAF0] text-sm" />
                <input required type="email" placeholder="Email Address" value={clientForm.email} onChange={(e) => setClientForm({ ...clientForm, email: e.target.value })} className="w-full h-11 px-3.5 rounded-xl border border-[#E6EAF0] text-sm" />
                <input placeholder="Phone Number" value={clientForm.phone} onChange={(e) => setClientForm({ ...clientForm, phone: e.target.value })} className="w-full h-11 px-3.5 rounded-xl border border-[#E6EAF0] text-sm" />
                <input placeholder="Home Address" value={clientForm.address} onChange={(e) => setClientForm({ ...clientForm, address: e.target.value })} className="w-full h-11 px-3.5 rounded-xl border border-[#E6EAF0] text-sm" />
                <div className="grid grid-cols-2 gap-3">
                  <select value={clientForm.branchId} onChange={(e) => setClientForm({ ...clientForm, branchId: e.target.value })} className="h-11 px-3 rounded-xl border border-[#E6EAF0] text-sm bg-white">
                    <option value="owerri">Owerri</option>
                    <option value="lagos">Lagos</option>
                    <option value="abuja">Abuja</option>
                    <option value="enugu">Enugu</option>
                    <option value="portharcourt">Port Harcourt</option>
                  </select>
                  <select value={clientForm.accountType} onChange={(e) => setClientForm({ ...clientForm, accountType: e.target.value })} className="h-11 px-3 rounded-xl border border-[#E6EAF0] text-sm bg-white">
                    <option value="FAMILY_CARE_MANAGER">Family Care Manager</option>
                    <option value="CARE_RECIPIENT">Care Recipient</option>
                  </select>
                </div>
                <Button type="submit" disabled={busy} className="w-full h-11 bg-[#212E61] text-white">
                  {busy ? "Saving..." : "Create Client Account"}
                </Button>
              </form>
            )}

            {modal === "beneficiary" && (
              <form onSubmit={handleCreateBeneficiary} className="space-y-3.5">
                <select value={benForm.familyManagerUid} onChange={(e) => setBenForm({ ...benForm, familyManagerUid: e.target.value })} className="w-full h-11 px-3 rounded-xl border border-[#E6EAF0] text-sm bg-white">
                  <option value="">Select Client Account</option>
                  {enrichedClients.map((c) => (
                    <option key={c.uid} value={c.uid}>{c.fullName || c.email} ({c.accountRef})</option>
                  ))}
                </select>
                <input required placeholder="Beneficiary Full Name" value={benForm.fullName} onChange={(e) => setBenForm({ ...benForm, fullName: e.target.value })} className="w-full h-11 px-3.5 rounded-xl border border-[#E6EAF0] text-sm" />
                <input placeholder="Relationship (e.g. Parent)" value={benForm.relationship} onChange={(e) => setBenForm({ ...benForm, relationship: e.target.value })} className="w-full h-11 px-3.5 rounded-xl border border-[#E6EAF0] text-sm" />
                <input placeholder="Home Address" value={benForm.address} onChange={(e) => setBenForm({ ...benForm, address: e.target.value })} className="w-full h-11 px-3.5 rounded-xl border border-[#E6EAF0] text-sm" />
                <Button type="submit" disabled={busy} className="w-full h-11 bg-[#212E61] text-white">
                  {busy ? "Saving..." : "Save Beneficiary"}
                </Button>
              </form>
            )}

            {modal === "agreement" && (
              <form onSubmit={handleCreateAgreement} className="space-y-3.5">
                <select required value={agreementForm.clientId} onChange={(e) => setAgreementForm({ ...agreementForm, clientId: e.target.value })} className="w-full h-11 px-3 rounded-xl border border-[#E6EAF0] text-sm bg-white">
                  <option value="">Select Client Account</option>
                  {enrichedClients.map((c) => (
                    <option key={c.uid} value={c.uid}>{c.fullName || c.email} ({c.accountRef})</option>
                  ))}
                </select>
                <input required placeholder="Agreement Title" value={agreementForm.title} onChange={(e) => setAgreementForm({ ...agreementForm, title: e.target.value })} className="w-full h-11 px-3.5 rounded-xl border border-[#E6EAF0] text-sm" />
                <div className="grid grid-cols-2 gap-3">
                  <input type="number" placeholder="Monthly Amount (NGN)" value={agreementForm.monthlyAmountNgn} onChange={(e) => setAgreementForm({ ...agreementForm, monthlyAmountNgn: e.target.value })} className="h-11 px-3.5 rounded-xl border border-[#E6EAF0] text-sm" />
                  <select value={agreementForm.serviceTier} onChange={(e) => setAgreementForm({ ...agreementForm, serviceTier: e.target.value })} className="h-11 px-3 rounded-xl border border-[#E6EAF0] text-sm bg-white">
                    <option value="TIER_1">Tier 1</option>
                    <option value="TIER_2">Tier 2</option>
                    <option value="TIER_3">Tier 3</option>
                    <option value="TIER_4">Tier 4</option>
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <input type="date" value={agreementForm.startDate} onChange={(e) => setAgreementForm({ ...agreementForm, startDate: e.target.value })} className="h-11 px-3.5 rounded-xl border border-[#E6EAF0] text-sm" />
                  <input type="date" value={agreementForm.endDate} onChange={(e) => setAgreementForm({ ...agreementForm, endDate: e.target.value })} className="h-11 px-3.5 rounded-xl border border-[#E6EAF0] text-sm" />
                </div>
                <Button type="submit" disabled={busy} className="w-full h-11 bg-[#212E61] text-white">
                  {busy ? "Creating..." : "Create Agreement"}
                </Button>
              </form>
            )}

            {modal === "pause" && (
              <form onSubmit={handleRecordPause} className="space-y-3.5">
                <p className="text-xs text-[#667085]">
                  Recording a pause calculates the caregiver retention share and client credit using the configurable policy below. No funds are transferred automatically.
                </p>
                <input type="date" required value={pauseForm.admissionDate} onChange={(e) => setPauseForm({ ...pauseForm, admissionDate: e.target.value })} className="w-full h-11 px-3.5 rounded-xl border border-[#E6EAF0] text-sm" />
                <div className="grid grid-cols-2 gap-3">
                  <input type="number" required min={0} placeholder="Remaining Value (NGN)" value={pauseForm.remainingContractValueNgn} onChange={(e) => setPauseForm({ ...pauseForm, remainingContractValueNgn: e.target.value })} className="h-11 px-3.5 rounded-xl border border-[#E6EAF0] text-sm" />
                  <input type="number" required min={0} max={100} placeholder="Caregiver Retention %" value={pauseForm.caregiverRetentionPct} onChange={(e) => setPauseForm({ ...pauseForm, caregiverRetentionPct: e.target.value })} className="h-11 px-3.5 rounded-xl border border-[#E6EAF0] text-sm" />
                </div>
                <textarea rows={3} placeholder="Verification notes..." value={pauseForm.notes} onChange={(e) => setPauseForm({ ...pauseForm, notes: e.target.value })} className="w-full p-3 rounded-xl border border-[#E6EAF0] text-sm" />
                <Button type="submit" disabled={busy} className="w-full h-11 bg-[#212E61] text-white">
                  {busy ? "Recording..." : "Record Temporary Pause"}
                </Button>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
