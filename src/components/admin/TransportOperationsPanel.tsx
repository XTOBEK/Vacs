import React, { useEffect, useState, type FormEvent } from "react";
import { CheckCircle2, MapPin, Plus, Truck, X, XCircle } from "lucide-react";
import { collection, doc, onSnapshot, setDoc } from "firebase/firestore";
import { db } from "../../lib/firebase";
import { getAuthenticatedHeaders } from "../../lib/rbac";
import { cn } from "../../lib/utils";
import { Button } from "../ui/Button";
import { formatNaira } from "../../lib/vacsTypes";
import type { TransportRequestRecord } from "../../lib/portalTypes";

export default function TransportOperationsPanel({
  user,
  clients = [],
}: {
  user: any;
  clients?: any[];
}) {
  const [requests, setRequests] = useState<TransportRequestRecord[]>([]);
  const [showAdd, setShowAdd] = useState(false);
  const [clientId, setClientId] = useState("");
  const [originState, setOriginState] = useState("Imo State");
  const [destinationState, setDestinationState] = useState("Ogun State");
  const [purpose, setPurpose] = useState("");
  const [estimatedFeeNgn, setEstimatedFeeNgn] = useState("25000");
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const loadRequests = async () => {
    try {
      const headers = await getAuthenticatedHeaders();
      const res = await fetch("/api/transport-requests", { headers });
      if (res.ok) {
        const d = await res.json();
        if (Array.isArray(d.requests)) setRequests(d.requests);
      }
    } catch {}
  };

  useEffect(() => {
    loadRequests();
    const unsub = onSnapshot(
      collection(db, "transport_requests"),
      (snap) => {
        const rows = snap.docs.map((d) => ({ id: d.id, ...d.data() })) as TransportRequestRecord[];
        if (rows.length > 0) setRequests(rows);
      },
      () => {}
    );
    return () => unsub();
  }, []);

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    if (!purpose.trim()) return;
    setSaving(true);
    try {
      const headers = await getAuthenticatedHeaders();
      const matchedClient = clients.find((c) => c.id === clientId);
      const res = await fetch("/api/transport-requests", {
        method: "POST",
        headers,
        body: JSON.stringify({
          clientId: matchedClient?.id || "",
          clientName: matchedClient?.fullName || matchedClient?.name || "",
          originState,
          destinationState,
          purpose: purpose.trim(),
          estimatedFeeNgn: Number(estimatedFeeNgn || 0),
          branchId: user?.branchId || "owerri",
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.request?.id) {
        await setDoc(doc(db, "transport_requests", data.request.id), data.request, { merge: true }).catch(() => {});
        setShowAdd(false);
        setPurpose("");
        setNotice("Transport request saved.");
        loadRequests();
      } else {
        setNotice(data?.error || "Could not save request. Please sign in and try again.");
      }
    } catch {
      setNotice("Could not reach the server. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  const handleDecision = async (reqItem: TransportRequestRecord, status: "APPROVED" | "REJECTED") => {
    try {
      const headers = await getAuthenticatedHeaders();
      const res = await fetch(`/api/transport-requests/${encodeURIComponent(reqItem.id)}`, {
        method: "PATCH",
        headers,
        body: JSON.stringify({ status }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        if (data.request?.id) {
          await setDoc(doc(db, "transport_requests", data.request.id), data.request, { merge: true }).catch(() => {});
        }
        setNotice(`Transport request ${reqItem.requestNumber} marked ${status.toLowerCase()}.`);
        loadRequests();
      } else {
        setNotice(data?.error || "Could not update request. Please check your access.");
      }
    } catch {
      setNotice("Could not reach the server. Please try again.");
    }
  };

  return (
    <section className="bg-white border border-[#E6EAF0] rounded-2xl p-5 sm:p-6 space-y-4 shadow-xs">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-10 h-10 rounded-xl bg-[#EEF6F6] border border-[#A3C7CF] text-[#212E61] flex items-center justify-center shrink-0">
            <Truck size={18} />
          </div>
          <div>
            <h3 className="text-base sm:text-lg font-bold text-[#212E61]">
              Caregiver Travel &amp; Inter-State Transport Requests
            </h3>
            <p className="text-xs text-[#667085]">
              Operations logistics for caregiver mobilization and client-linked inter-state accompaniment.
            </p>
          </div>
        </div>
        <Button
          type="button"
          onClick={() => setShowAdd((v) => !v)}
          className="h-9 px-4 rounded-xl bg-[#212E61] text-white text-xs font-bold gap-1.5 shrink-0"
        >
          <Plus size={14} /> New Transport Request
        </Button>
      </div>

      {notice && (
        <div className="p-3 rounded-xl bg-[#D1FAE5] border border-[#A7F3D0] text-[#065F46] text-xs font-semibold">
          {notice}
        </div>
      )}

      {showAdd && (
        <form onSubmit={handleCreate} className="p-4 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <select
            value={clientId}
            onChange={(e) => setClientId(e.target.value)}
            className="h-10 px-3 rounded-xl border border-[#E6EAF0] bg-white text-xs"
          >
            <option value="">General Operations (No specific client)</option>
            {clients.map((c) => (
              <option key={c.id} value={c.id}>
                {c.fullName || c.name}
              </option>
            ))}
          </select>
          <input
            type="text"
            value={originState}
            onChange={(e) => setOriginState(e.target.value)}
            placeholder="Origin State"
            className="h-10 px-3 rounded-xl border border-[#E6EAF0] bg-white text-xs"
          />
          <input
            type="text"
            value={destinationState}
            onChange={(e) => setDestinationState(e.target.value)}
            placeholder="Destination State"
            className="h-10 px-3 rounded-xl border border-[#E6EAF0] bg-white text-xs"
          />
          <input
            type="number"
            value={estimatedFeeNgn}
            onChange={(e) => setEstimatedFeeNgn(e.target.value)}
            placeholder="Estimated Fee (NGN)"
            className="h-10 px-3 rounded-xl border border-[#E6EAF0] bg-white text-xs"
          />
          <input
            required
            type="text"
            value={purpose}
            onChange={(e) => setPurpose(e.target.value)}
            placeholder="Purpose of travel or client accompaniment..."
            className="sm:col-span-2 lg:col-span-3 h-10 px-3 rounded-xl border border-[#E6EAF0] bg-white text-xs"
          />
          <Button type="submit" disabled={saving} className="h-10 rounded-xl bg-[#212E61] text-white text-xs font-bold">
            {saving ? "Saving..." : "Submit Request"}
          </Button>
        </form>
      )}

      {requests.length === 0 ? (
        <div className="p-8 rounded-xl bg-[#F7F8FA] border border-dashed border-[#E6EAF0] text-center text-xs text-[#667085]">
          No transport requests available.
        </div>
      ) : (
        <div className="space-y-2.5">
          {requests.map((r) => (
            <div key={r.id} className="p-4 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-0.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-bold text-[#86602B]">{r.requestNumber}</span>
                  <span className="text-sm font-bold text-[#212E61]">
                    {r.originState} → {r.destinationState}
                  </span>
                  {r.clientName && (
                    <span className="px-2 py-0.5 rounded bg-white border border-[#E6EAF0] text-[11px] font-semibold text-[#212E61]">
                      Client: {r.clientName}
                    </span>
                  )}
                </div>
                <p className="text-xs text-[#475569]">
                  {r.purpose} · Estimated Fee: <strong className="text-[#212E61]">{formatNaira(r.estimatedFeeNgn)}</strong>
                </p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <span
                  className={cn(
                    "px-2.5 py-1 rounded-full border text-[11px] font-semibold",
                    r.status === "APPROVED"
                      ? "bg-[#D1FAE5] text-[#065F46] border-[#A7F3D0]"
                      : r.status === "REJECTED"
                      ? "bg-[#FEE2E2] text-[#991B1B] border-[#FECACA]"
                      : "bg-[#FEF3C7] text-[#92400E] border-[#FDE68A]"
                  )}
                >
                  {r.status.replace(/_/g, " ")}
                </span>
                {r.status === "PENDING_REVIEW" && (
                  <>
                    <Button size="sm" onClick={() => handleDecision(r, "APPROVED")} className="h-8 px-3 rounded-lg bg-[#212E61] text-white text-xs">
                      Approve
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => handleDecision(r, "REJECTED")} className="h-8 px-3 rounded-lg text-xs">
                      Reject
                    </Button>
                  </>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
