import { useCallback, useEffect, useMemo, useState } from "react";
import {
  collection,
  doc,
  getDoc,
  onSnapshot,
  query,
  where,
} from "firebase/firestore";
import { auth, db } from "../../lib/firebase";
import { getAuthenticatedHeaders, resolveCanonicalRole } from "../../lib/rbac";
import {
  getVerifiedShiftHours,
  isShiftAttendanceVerified,
} from "../../lib/operationalMetrics";
import {
  buildFamilyTimelineEvents,
  DEFAULT_FAMILY_PERMISSIONS,
  type BeneficiaryRecord,
  type ClientDocumentRecord,
  type FamilyAccessPermissions,
  type FamilyAccessRecord,
  type FamilyTimelineEvent,
  type HospitalisationCaseRecord,
  type SupportTicketRecord,
} from "../../lib/portalTypes";

function toMs(val: any): number {
  if (!val) return 0;
  if (typeof val === "number") return val;
  if (typeof val === "string") {
    const t = Date.parse(val);
    return Number.isNaN(t) ? 0 : t;
  }
  if (typeof val?.toMillis === "function") return val.toMillis();
  if (typeof val?.seconds === "number") return val.seconds * 1000;
  return 0;
}

export function useClientPortalData(user: any) {
  const uid = auth.currentUser?.uid || user?.uid || "";
  const userEmail = String(user?.email || auth.currentUser?.email || "").toLowerCase().trim();
  const canonicalRole = resolveCanonicalRole(user);
  const isCareRecipient = canonicalRole === "CARE_RECIPIENT";

  const [beneficiaries, setBeneficiaries] = useState<BeneficiaryRecord[]>([]);
  const [clientsFallback, setClientsFallback] = useState<any[]>([]);
  const [familyAccessList, setFamilyAccessList] = useState<FamilyAccessRecord[]>([]);
  const [selectedBeneficiaryId, setSelectedBeneficiaryId] = useState<string>(() => {
    try {
      return sessionStorage.getItem(`vacs_selected_ben_${uid}`) || "";
    } catch {
      return "";
    }
  });

  const [shifts, setShifts] = useState<any[]>([]);
  const [careLogs, setCareLogs] = useState<any[]>([]);
  const [invoices, setInvoices] = useState<any[]>([]);
  const [paymentProofs, setPaymentProofs] = useState<any[]>([]);
  const [agreements, setAgreements] = useState<any[]>([]);
  const [documents, setDocuments] = useState<ClientDocumentRecord[]>([]);
  const [tickets, setTickets] = useState<SupportTicketRecord[]>([]);
  const [messages, setMessages] = useState<any[]>([]);
  const [incidents, setIncidents] = useState<any[]>([]);
  const [hospitalisations, setHospitalisations] = useState<HospitalisationCaseRecord[]>([]);
  const [notifications, setNotifications] = useState<any[]>([]);
  const [wallet, setWallet] = useState<any>({ balance: 0, currency: "NGN" });
  const [caregiverProfile, setCaregiverProfile] = useState<any>(null);
  const [rnProfile, setRnProfile] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  const selectBeneficiary = useCallback(
    (id: string) => {
      setSelectedBeneficiaryId(id);
      try {
        if (uid) sessionStorage.setItem(`vacs_selected_ben_${uid}`, id);
      } catch {}
    },
    [uid]
  );

  // Load API records (beneficiaries, access, invoices, tickets, hospitalisation cases, messages)
  const refreshFromServer = useCallback(async () => {
    if (!uid) return;
    try {
      const headers = await getAuthenticatedHeaders();
      const [benRes, accRes, invRes, tktRes, hospRes, proofRes] = await Promise.all([
        fetch("/api/family/beneficiaries", { headers }),
        fetch("/api/family/access", { headers }),
        fetch("/api/invoices", { headers }),
        fetch("/api/support-tickets", { headers }),
        fetch("/api/hospitalisation-cases", { headers }),
        fetch(`/api/payments/proof-of-payment?payerId=${encodeURIComponent(uid)}`, { headers }),
      ]);
      if (benRes.ok) {
        const d = await benRes.json();
        if (Array.isArray(d.beneficiaries)) {
          setBeneficiaries((prev) => {
            const map = new Map<string, BeneficiaryRecord>();
            for (const p of prev) map.set(p.id, p);
            for (const b of d.beneficiaries) map.set(b.id, { ...(map.get(b.id) || {}), ...b });
            return Array.from(map.values());
          });
        }
      }
      if (accRes.ok) {
        const d = await accRes.json();
        if (Array.isArray(d.accessList)) setFamilyAccessList(d.accessList);
      }
      if (invRes.ok) {
        const d = await invRes.json();
        if (Array.isArray(d.invoices)) {
          setInvoices((prev) => {
            const map = new Map<string, any>();
            for (const p of prev) map.set(p.id, p);
            for (const item of d.invoices) map.set(item.id, { ...(map.get(item.id) || {}), ...item });
            return Array.from(map.values());
          });
        }
      }
      if (tktRes.ok) {
        const d = await tktRes.json();
        if (Array.isArray(d.tickets)) setTickets(d.tickets);
      }
      if (hospRes.ok) {
        const d = await hospRes.json();
        if (Array.isArray(d.cases)) setHospitalisations(d.cases);
      }
      if (proofRes.ok) {
        const d = await proofRes.json();
        if (Array.isArray(d.proofs)) setPaymentProofs(d.proofs);
      }
    } catch {
      // non-blocking offline/static fallback
    }
  }, [uid]);

  useEffect(() => {
    if (!uid) {
      setLoading(false);
      return;
    }

    refreshFromServer().finally(() => setLoading(false));

    // Firestore listeners scoped by uid / familyManagerUid / recipientUid
    const unsubs: Array<() => void> = [];

    unsubs.push(
      onSnapshot(
        query(collection(db, "beneficiaries"), where("familyManagerUid", "==", uid)),
        (snap) => {
          const rows = snap.docs.map((d) => ({ id: d.id, ...d.data() })) as BeneficiaryRecord[];
          setBeneficiaries((prev) => {
            const map = new Map<string, BeneficiaryRecord>();
            for (const p of prev) map.set(p.id, p);
            for (const r of rows) map.set(r.id, { ...(map.get(r.id) || {}), ...r });
            return Array.from(map.values());
          });
        },
        () => {}
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, "beneficiaries"), where("recipientUid", "==", uid)),
        (snap) => {
          const rows = snap.docs.map((d) => ({ id: d.id, ...d.data() })) as BeneficiaryRecord[];
          if (rows.length > 0) {
            setBeneficiaries((prev) => {
              const map = new Map<string, BeneficiaryRecord>();
              for (const p of prev) map.set(p.id, p);
              for (const r of rows) map.set(r.id, { ...(map.get(r.id) || {}), ...r });
              return Array.from(map.values());
            });
          }
        },
        () => {}
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, "beneficiaries"), where("careRecipientUid", "==", uid)),
        (snap) => {
          const rows = snap.docs.map((d) => ({ id: d.id, ...d.data() })) as BeneficiaryRecord[];
          if (rows.length > 0) {
            setBeneficiaries((prev) => {
              const map = new Map<string, BeneficiaryRecord>();
              for (const p of prev) map.set(p.id, p);
              for (const r of rows) map.set(r.id, { ...(map.get(r.id) || {}), ...r });
              return Array.from(map.values());
            });
          }
        },
        () => {}
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, "clients"), where("uid", "==", uid)),
        (snap) => {
          setClientsFallback(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
        },
        () => {}
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, "clients"), where("familyManagerUid", "==", uid)),
        (snap) => {
          const rows = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
          if (rows.length > 0) {
            setClientsFallback((prev) => {
              const map = new Map<string, any>();
              for (const p of prev) map.set(p.id, p);
              for (const r of rows) map.set(r.id, { ...(map.get(r.id) || {}), ...r });
              return Array.from(map.values());
            });
          }
        },
        () => {}
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, "family_access"), where("familyManagerUid", "==", uid)),
        (snap) => {
          const rows = snap.docs.map((d) => ({ id: d.id, ...d.data() })) as FamilyAccessRecord[];
          if (rows.length > 0) setFamilyAccessList(rows);
        },
        () => {}
      )
    );

    unsubs.push(
      onSnapshot(
        doc(db, "users", uid, "wallet", "main"),
        (snap) => {
          if (snap.exists()) setWallet(snap.data());
        },
        () => {}
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, "notifications"), where("userId", "==", uid)),
        (snap) => {
          const list = snap.docs
            .map((d) => ({ id: d.id, ...d.data() }))
            .sort((a: any, b: any) => toMs(b.createdAt) - toMs(a.createdAt));
          setNotifications(list);
        },
        () => {}
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, "support_tickets"), where("familyManagerUid", "==", uid)),
        (snap) => {
          const rows = snap.docs.map((d) => ({ id: d.id, ...d.data() })) as SupportTicketRecord[];
          if (rows.length > 0) {
            setTickets((prev) => {
              const map = new Map<string, SupportTicketRecord>();
              for (const p of prev) map.set(p.id, p);
              for (const r of rows) map.set(r.id, r);
              return Array.from(map.values()).sort((a, b) =>
                String(b.updatedAtIso || "").localeCompare(String(a.updatedAtIso || ""))
              );
            });
          }
        },
        () => {}
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, "client_documents"), where("familyManagerUid", "==", uid)),
        (snap) => {
          const rows = snap.docs
            .map((d) => ({ id: d.id, ...d.data() }) as ClientDocumentRecord)
            .filter((d) => d.clientVisible !== false);
          setDocuments(rows);
        },
        () => {}
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, "hospitalisation_cases"), where("familyManagerUid", "==", uid)),
        (snap) => {
          const rows = snap.docs.map((d) => ({ id: d.id, ...d.data() })) as HospitalisationCaseRecord[];
          if (rows.length > 0) setHospitalisations(rows);
        },
        () => {}
      )
    );

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [uid, refreshFromServer]);

  // Unified list of accessible beneficiaries (from beneficiaries collection + clients fallback + user profile fallback)
  const effectiveBeneficiaries: BeneficiaryRecord[] = useMemo(() => {
    const map = new Map<string, BeneficiaryRecord>();
    for (const b of beneficiaries) {
      map.set(b.id, b);
    }
    for (const c of clientsFallback) {
      if (!map.has(c.id)) {
        map.set(c.id, {
          id: c.id,
          accountRef: c.accountRef || `VACS-${String(c.id).slice(-6).toUpperCase()}`,
          familyManagerUid: c.familyManagerUid || c.uid || uid,
          familyManagerName: c.familyManagerName || user?.fullName || "",
          recipientUid: c.recipientUid || "",
          fullName: c.fullName || c.name || user?.fullName || "Care Recipient",
          relationship: c.relationship || (isCareRecipient ? "Self" : "Parent"),
          phone: c.phone || user?.phone || "",
          address: c.address || user?.address || "",
          state: c.state || user?.assignedState || "",
          stateLga: c.stateLga || "",
          branchId: c.branchId || user?.branchId || "owerri",
          serviceTier: c.serviceTier || c.tier || "TIER_2",
          serviceTierLabel: c.serviceTierLabel || c.tier || "Home Care Support",
          status: c.status || "ACTIVE",
          carePlanNotes: c.carePlanNotes || "",
          requestedActivities: c.requestedActivities || ["Personal Care Support", "Meal Assistance", "Companionship"],
          assignedCaregiverId: c.assignedCaregiverId || c.assignedStaffId || "",
          assignedCaregiverName: c.assignedCaregiverName || "",
          assignedCoordinatorId: c.assignedCoordinatorId || "",
          assignedCoordinatorName: c.assignedCoordinatorName || "",
          assignedRnId: c.assignedRnId || "",
          assignedRnName: c.assignedRnName || "",
          profileImage: c.profileImage || user?.profileImage || "",
          creditBalanceNgn: Number(c.creditBalanceNgn || 0),
          createdAt: c.createdAt || user?.createdAt || "",
          updatedAt: c.updatedAt || "",
        });
      }
    }
    // If legacy client user has no separate clients/beneficiaries doc yet, derive single primary view from user doc
    if (map.size === 0 && user && uid) {
      map.set(uid, {
        id: uid,
        accountRef: user.accountRef || `VACS-${uid.slice(-6).toUpperCase()}`,
        familyManagerUid: user.familyManagerUid || uid,
        familyManagerName: user.fullName || user.full_name || user.email,
        recipientUid: isCareRecipient ? uid : "",
        fullName: user.beneficiaryName || user.fullName || user.full_name || "Care Recipient",
        relationship: isCareRecipient ? "Self" : user.relationship || "Care Recipient",
        phone: user.phone || "",
        address: user.address || "",
        state: user.assignedState || user.state || "",
        stateLga: user.stateLga || "",
        branchId: user.branchId || "owerri",
        serviceTier: user.serviceTier || user.tier || "TIER_2",
        serviceTierLabel: user.serviceTierLabel || user.tier || "Home Care Support",
        status: String(user.status || "ACTIVE").toUpperCase(),
        assignedCaregiverId: user.assignedCaregiverId || user.assignedStaffId || "",
        assignedCaregiverName: user.assignedCaregiverName || "",
        profileImage: user.profileImage || "",
        creditBalanceNgn: 0,
        createdAt: user.createdAt || new Date().toISOString(),
      });
    }
    return Array.from(map.values());
  }, [beneficiaries, clientsFallback, user, uid, isCareRecipient]);

  const activeBeneficiary: BeneficiaryRecord | null = useMemo(() => {
    if (effectiveBeneficiaries.length === 0) return null;
    const found = effectiveBeneficiaries.find((b) => b.id === selectedBeneficiaryId);
    return found || effectiveBeneficiaries[0];
  }, [effectiveBeneficiaries, selectedBeneficiaryId]);

  const activePermissions: FamilyAccessPermissions = useMemo(() => {
    if (isCareRecipient) return DEFAULT_FAMILY_PERMISSIONS.CARE_RECIPIENT;
    const granted = familyAccessList.find(
      (a) =>
        a.status === "ACCEPTED" &&
        (a.memberUid === uid || (userEmail && a.inviteeEmail.toLowerCase() === userEmail)) &&
        (!activeBeneficiary || a.beneficiaryIds.length === 0 || a.beneficiaryIds.includes(activeBeneficiary.id))
    );
    if (granted && granted.familyManagerUid !== uid) {
      return { ...DEFAULT_FAMILY_PERMISSIONS.AUTHORIZED_VIEWER, ...(granted.permissions || {}) };
    }
    return DEFAULT_FAMILY_PERMISSIONS.FAMILY_CARE_MANAGER;
  }, [isCareRecipient, familyAccessList, uid, userEmail, activeBeneficiary]);

  // Real-time listeners for shifts, care_logs, invoices, agreements, messages, incidents scoped to activeBeneficiary & uid
  useEffect(() => {
    if (!uid) return;
    const targetIds = Array.from(new Set([uid, activeBeneficiary?.id].filter(Boolean) as string[]));
    const unsubs: Array<() => void> = [];

    for (const targetId of targetIds) {
      unsubs.push(
        onSnapshot(
          query(collection(db, "shifts"), where("clientId", "==", targetId)),
          (snap) => {
            const rows = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
            setShifts((prev) => {
              const map = new Map<string, any>();
              for (const p of prev) map.set(p.id, p);
              for (const r of rows) map.set(r.id, r);
              return Array.from(map.values()).sort((a, b) =>
                String(b.date || b.startTime || "").localeCompare(String(a.date || a.startTime || ""))
              );
            });
          },
          () => {}
        )
      );

      unsubs.push(
        onSnapshot(
          query(collection(db, "care_logs"), where("clientId", "==", targetId)),
          (snap) => {
            const rows = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
            setCareLogs((prev) => {
              const map = new Map<string, any>();
              for (const p of prev) map.set(p.id, p);
              for (const r of rows) map.set(r.id, r);
              return Array.from(map.values()).sort((a, b) => toMs(b.timestamp) - toMs(a.timestamp));
            });
          },
          () => {}
        )
      );

      unsubs.push(
        onSnapshot(
          query(collection(db, "invoices"), where("clientId", "==", targetId)),
          (snap) => {
            const rows = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
            setInvoices((prev) => {
              const map = new Map<string, any>();
              for (const p of prev) map.set(p.id, p);
              for (const r of rows) map.set(r.id, r);
              return Array.from(map.values());
            });
          },
          () => {}
        )
      );

      unsubs.push(
        onSnapshot(
          query(collection(db, "client_agreements"), where("clientId", "==", targetId)),
          (snap) => {
            const rows = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
            setAgreements((prev) => {
              const map = new Map<string, any>();
              for (const p of prev) map.set(p.id, p);
              for (const r of rows) map.set(r.id, r);
              return Array.from(map.values());
            });
          },
          () => {}
        )
      );

      unsubs.push(
        onSnapshot(
          query(
            collection(db, "collaboration_messages"),
            where("channelId", "==", "client-updates"),
            where("clientId", "==", targetId)
          ),
          (snap) => {
            const rows = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
            setMessages((prev) => {
              const map = new Map<string, any>();
              for (const p of prev) map.set(p.id, p);
              for (const r of rows) map.set(r.id, r);
              return Array.from(map.values()).sort((a, b) =>
                String(a.createdAtIso || "").localeCompare(String(b.createdAtIso || ""))
              );
            });
          },
          () => {}
        )
      );
    }

    unsubs.push(
      onSnapshot(
        query(collection(db, "security_incidents"), where("reporterId", "==", uid)),
        (snap) => {
          setIncidents(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
        },
        () => {}
      )
    );

    return () => unsubs.forEach((u) => u());
  }, [uid, activeBeneficiary?.id]);

  // Load assigned caregiver & RN supervisor profiles
  useEffect(() => {
    const cgId = activeBeneficiary?.assignedCaregiverId;
    const rnId = activeBeneficiary?.assignedRnId;
    let active = true;
    (async () => {
      if (cgId) {
        try {
          const cgSnap = await getDoc(doc(db, "users", cgId));
          if (active && cgSnap.exists()) {
            const cgData = cgSnap.data();
            setCaregiverProfile({ id: cgSnap.id, ...cgData });
            const supId = rnId || cgData.supervisorId;
            if (supId) {
              const svSnap = await getDoc(doc(db, "users", supId));
              if (active && svSnap.exists()) setRnProfile({ id: svSnap.id, ...svSnap.data() });
            }
          }
        } catch {}
      } else {
        setCaregiverProfile(null);
      }
      if (rnId && !rnProfile) {
        try {
          const svSnap = await getDoc(doc(db, "users", rnId));
          if (active && svSnap.exists()) setRnProfile({ id: svSnap.id, ...svSnap.data() });
        } catch {}
      }
    })();
    return () => {
      active = false;
    };
  }, [activeBeneficiary?.assignedCaregiverId, activeBeneficiary?.assignedRnId]);

  // Scope records to activeBeneficiary (while also matching legacy uid-keyed records when single beneficiary)
  const matchesActiveBeneficiary = useCallback(
    (rec: any) => {
      if (!activeBeneficiary) return true;
      const recTarget = rec.beneficiaryId || rec.clientId || rec.clientRecordId;
      if (recTarget === activeBeneficiary.id) return true;
      if (effectiveBeneficiaries.length === 1 && recTarget === uid) return true;
      return false;
    },
    [activeBeneficiary, effectiveBeneficiaries.length, uid]
  );

  const scopedShifts = useMemo(
    () => shifts.filter(matchesActiveBeneficiary),
    [shifts, matchesActiveBeneficiary]
  );

  // Only RN_APPROVED / rnReviewed reports are exposed with content to family/recipient!
  const scopedApprovedReports = useMemo(
    () =>
      careLogs
        .filter(matchesActiveBeneficiary)
        .filter(
          (l) =>
            String(l.reportStatus || "").toUpperCase() === "RN_APPROVED" ||
            l.rnReviewed === true
        ),
    [careLogs, matchesActiveBeneficiary]
  );

  const scopedAllReportsMeta = useMemo(
    () => careLogs.filter(matchesActiveBeneficiary),
    [careLogs, matchesActiveBeneficiary]
  );

  const scopedInvoices = useMemo(
    () => invoices.filter(matchesActiveBeneficiary),
    [invoices, matchesActiveBeneficiary]
  );

  const scopedAgreements = useMemo(
    () => agreements.filter(matchesActiveBeneficiary),
    [agreements, matchesActiveBeneficiary]
  );

  const scopedTickets = useMemo(
    () => tickets.filter(matchesActiveBeneficiary),
    [tickets, matchesActiveBeneficiary]
  );

  const scopedHospitalisations = useMemo(
    () => hospitalisations.filter(matchesActiveBeneficiary),
    [hospitalisations, matchesActiveBeneficiary]
  );

  const scopedDocuments = useMemo(() => {
    const base = documents.filter(matchesActiveBeneficiary);
    // Synthesize downloadable document entries from executed agreements & paid invoices if not already in client_documents
    const bySource = new Set(base.map((d) => d.sourceRecordId).filter(Boolean));
    const derived: ClientDocumentRecord[] = [...base];
    for (const agr of scopedAgreements) {
      if (!bySource.has(agr.id)) {
        derived.push({
          id: `doc-agr-${agr.id}`,
          familyManagerUid: uid,
          beneficiaryId: activeBeneficiary?.id || uid,
          beneficiaryName: activeBeneficiary?.fullName || agr.clientName,
          title: `Service Agreement — ${agr.agreementType || "Care & Indemnity"}`,
          category: "SERVICE_AGREEMENT",
          summary: `Reference: ${agr.agreementRef || agr.id} · Status: ${agr.status || "ACTIVE"}`,
          sourceRecordId: agr.id,
          clientVisible: true,
          uploadedBy: "VACS Administration",
          createdAtIso: agr.updatedAt || agr.createdAt || new Date().toISOString(),
        });
      }
    }
    return derived.sort((a, b) => String(b.createdAtIso).localeCompare(String(a.createdAtIso)));
  }, [documents, scopedAgreements, matchesActiveBeneficiary, uid, activeBeneficiary]);

  // Metrics (100% real records, never fabricated)
  const metrics = useMemo(() => {
    let upcomingVisits = 0;
    let completedVisits = 0;
    let missedVisits = 0;
    let cancelledVisits = 0;
    let rescheduledVisits = 0;
    let verifiedServiceHours = 0;
    let nextScheduledVisit: any = null;

    const upcomingCandidates: any[] = [];

    for (const s of scopedShifts) {
      const st = String(s.status || "SCHEDULED").toUpperCase();
      if (isShiftAttendanceVerified(s)) {
        completedVisits += 1;
        verifiedServiceHours += getVerifiedShiftHours(s);
      } else if (st === "CANCELLED") {
        cancelledVisits += 1;
      } else if (st === "RESCHEDULED") {
        rescheduledVisits += 1;
      } else if (st === "MISSED" || st === "NO_SHOW") {
        missedVisits += 1;
      } else {
        upcomingVisits += 1;
        upcomingCandidates.push(s);
      }
    }

    upcomingCandidates.sort((a, b) =>
      String(a.date || a.startTime || "").localeCompare(String(b.date || b.startTime || ""))
    );
    nextScheduledVisit = upcomingCandidates[0] || null;

    let outstandingBalanceNgn = 0;
    let totalPaidNgn = 0;
    for (const inv of scopedInvoices) {
      const st = String(inv.status || "").toUpperCase();
      const amt = Number(inv.amount || 0);
      if (st === "PAID") totalPaidNgn += amt;
      else if (st !== "VOIDED") outstandingBalanceNgn += amt;
    }

    const unreadNotificationsCount = notifications.filter((n) => !n.read).length;

    return {
      upcomingVisits,
      completedVisits,
      missedVisits,
      cancelledVisits,
      rescheduledVisits,
      verifiedServiceHours: Math.round(verifiedServiceHours * 10) / 10,
      outstandingBalanceNgn,
      totalPaidNgn,
      nextScheduledVisit,
      latestApprovedReport: scopedApprovedReports[0] || null,
      unreadNotificationsCount,
    };
  }, [scopedShifts, scopedInvoices, scopedApprovedReports, notifications]);

  const timelineEvents: FamilyTimelineEvent[] = useMemo(
    () =>
      buildFamilyTimelineEvents({
        beneficiary: activeBeneficiary,
        shifts: scopedShifts,
        approvedReports: scopedApprovedReports,
        allReportsMeta: scopedAllReportsMeta,
        agreements: scopedAgreements,
        incidents,
        messages,
        tickets: scopedTickets,
        hospitalisations: scopedHospitalisations,
      }),
    [
      activeBeneficiary,
      scopedShifts,
      scopedApprovedReports,
      scopedAllReportsMeta,
      scopedAgreements,
      incidents,
      messages,
      scopedTickets,
      scopedHospitalisations,
    ]
  );

  return {
    uid,
    canonicalRole,
    isCareRecipient,
    loading,
    beneficiaries: effectiveBeneficiaries,
    activeBeneficiary,
    selectBeneficiary,
    activePermissions,
    familyAccessList,
    shifts: scopedShifts,
    approvedReports: scopedApprovedReports,
    invoices: scopedInvoices,
    paymentProofs,
    agreements: scopedAgreements,
    documents: scopedDocuments,
    tickets: scopedTickets,
    messages,
    incidents,
    hospitalisations: scopedHospitalisations,
    notifications,
    wallet,
    caregiverProfile,
    rnProfile,
    metrics,
    timelineEvents,
    refreshFromServer,
  };
}
