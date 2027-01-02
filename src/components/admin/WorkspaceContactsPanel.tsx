import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Mail,
  Phone,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
} from "lucide-react";
import { auth } from "../../lib/firebase";
import { Button } from "../ui/Button";
import { safeParseJson } from "../../lib/safeJson";
import {
  type GoogleContactItem,
  createGoogleContact,
  deleteGoogleContact,
  listGoogleContacts,
  updateGoogleContactNotes,
} from "../../lib/googleWorkspace";
import type { ConfirmActionSpec } from "./WorkspaceMeetPanel";

interface CrmProspectLite {
  id: string;
  fullName: string;
  email: string;
  phone: string;
  leadType: string;
  stage?: string;
  outreachStatus?: string;
  notes?: string;
}

export interface ContactPrefillSpec {
  fullName?: string;
  email?: string;
  phone?: string;
  organization?: string;
  notes?: string;
}

export default function WorkspaceContactsPanel({
  accessToken,
  onFeedback,
  onError,
  onRequestConfirm,
  prefill,
}: {
  accessToken: string;
  onFeedback: (msg: { type: "ok" | "err"; text: string }) => void;
  onError: (err: unknown, fallback: string) => void;
  onRequestConfirm: (spec: ConfirmActionSpec) => void;
  prefill?: ContactPrefillSpec;
}) {
  const [contacts, setContacts] = useState<GoogleContactItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [search, setSearch] = useState("");

  // Add contact form
  const [fullName, setFullName] = useState(prefill?.fullName || "");
  const [email, setEmail] = useState(prefill?.email || "");
  const [phone, setPhone] = useState(prefill?.phone || "");
  const [organization, setOrganization] = useState(prefill?.organization || "VACS Outreach");
  const [notes, setNotes] = useState(prefill?.notes || "");

  useEffect(() => {
    if (!prefill) return;
    if (prefill.fullName) setFullName(prefill.fullName);
    if (prefill.email) setEmail(prefill.email);
    if (prefill.phone) setPhone(prefill.phone);
    if (prefill.organization) setOrganization(prefill.organization);
    if (prefill.notes) setNotes(prefill.notes);
  }, [prefill?.fullName, prefill?.email, prefill?.phone, prefill?.organization, prefill?.notes]);

  // Selected contact note editor
  const [selectedResourceName, setSelectedResourceName] = useState<string | null>(null);
  const [draftNotes, setDraftNotes] = useState("");

  // CRM bridge
  const [crmProspects, setCrmProspects] = useState<CrmProspectLite[]>([]);
  const [crmLoading, setCrmLoading] = useState(false);

  const loadContacts = useCallback(async () => {
    setLoading(true);
    try {
      const list = await listGoogleContacts(accessToken);
      setContacts(list);
    } catch (err) {
      onError(err, "Could not load Google Contacts.");
    } finally {
      setLoading(false);
    }
  }, [accessToken, onError]);

  useEffect(() => {
    loadContacts();
  }, [loadContacts]);

  const filteredContacts = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return contacts;
    return contacts.filter(
      (c) =>
        c.displayName.toLowerCase().includes(q) ||
        c.email.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q) ||
        c.organization.toLowerCase().includes(q) ||
        c.notes.toLowerCase().includes(q)
    );
  }, [contacts, search]);

  const selectedContact = useMemo(
    () =>
      filteredContacts.find((c) => c.resourceName === selectedResourceName) ||
      null,
    [filteredContacts, selectedResourceName]
  );

  useEffect(() => {
    if (selectedContact) {
      setDraftNotes(selectedContact.notes || "");
    }
  }, [selectedContact?.resourceName, selectedContact?.notes]);

  const handleAddContact = (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName.trim()) {
      onFeedback({ type: "err", text: "Please enter the contact name." });
      return;
    }
    onRequestConfirm({
      title: "Save New Google Contact",
      description: `Save "${fullName.trim()}" to your Google Contacts for outreach follow-up?`,
      confirmLabel: "Save Contact",
      onConfirm: async () => {
        setBusy(true);
        try {
          const created = await createGoogleContact(accessToken, {
            fullName: fullName.trim(),
            email: email.trim(),
            phone: phone.trim(),
            organization: organization.trim(),
            notes: notes.trim(),
          });
          setContacts((prev) => [created, ...prev]);
          setFullName("");
          setEmail("");
          setPhone("");
          setNotes("");
          onFeedback({ type: "ok", text: `Saved "${created.displayName}" to Google Contacts.` });
        } catch (err) {
          onError(err, "Could not save this contact.");
        } finally {
          setBusy(false);
        }
      },
    });
  };

  const handleSaveNotes = () => {
    if (!selectedContact) return;
    onRequestConfirm({
      title: "Update Outreach Notes",
      description: `Update the saved outreach notes for "${selectedContact.displayName}" in Google Contacts?`,
      confirmLabel: "Save Notes",
      onConfirm: async () => {
        setBusy(true);
        try {
          const updated = await updateGoogleContactNotes(
            accessToken,
            selectedContact,
            draftNotes
          );
          setContacts((prev) =>
            prev.map((c) => (c.resourceName === updated.resourceName ? updated : c))
          );
          onFeedback({ type: "ok", text: `Updated notes for "${updated.displayName}".` });
        } catch (err) {
          onError(err, "Could not update contact notes.");
        } finally {
          setBusy(false);
        }
      },
    });
  };

  const confirmRemoveContact = (contact: GoogleContactItem) => {
    onRequestConfirm({
      title: "Delete Google Contact",
      description: `Remove "${contact.displayName}" permanently from your Google Contacts?`,
      confirmLabel: "Delete Contact",
      onConfirm: async () => {
        setBusy(true);
        try {
          await deleteGoogleContact(accessToken, contact.resourceName);
          setContacts((prev) => prev.filter((c) => c.resourceName !== contact.resourceName));
          if (selectedResourceName === contact.resourceName) {
            setSelectedResourceName(null);
          }
          onFeedback({ type: "ok", text: `Removed "${contact.displayName}" from Google Contacts.` });
        } catch (err) {
          onError(err, "Could not delete this contact.");
        } finally {
          setBusy(false);
        }
      },
    });
  };

  const handleLoadCrmProspects = async () => {
    setCrmLoading(true);
    try {
      const token = await auth.currentUser?.getIdToken().catch(() => null);
      const headers = token ? { Authorization: `Bearer ${token}` } : {};
      const [clientsRes, creatorsRes] = await Promise.all([
        fetch("/api/crm/leads?leadType=CLIENT", { headers }),
        fetch("/api/crm/leads?leadType=CREATOR_OUTREACH", { headers }),
      ]);
      const clientsData = clientsRes.ok ? await safeParseJson(clientsRes) : { leads: [] };
      const creatorsData = creatorsRes.ok ? await safeParseJson(creatorsRes) : { leads: [] };
      const merged: CrmProspectLite[] = [
        ...(Array.isArray(clientsData.leads) ? clientsData.leads : []),
        ...(Array.isArray(creatorsData.leads) ? creatorsData.leads : []),
      ].filter((p: any) => !p.isExcluded);
      setCrmProspects(merged);
      if (merged.length === 0) {
        onFeedback({ type: "err", text: "No CRM records found right now." });
      }
    } catch {
      onFeedback({ type: "err", text: "Could not load CRM prospects right now." });
    } finally {
      setCrmLoading(false);
    }
  };

  const confirmPushCrmToContacts = (p: CrmProspectLite) => {
    const label = p.leadType === "CREATOR_OUTREACH" ? "VACS Creator Outreach" : "VACS Family Lead";
    const summaryNote = [
      label,
      p.outreachStatus || p.stage ? `Status: ${p.outreachStatus || p.stage}` : "",
      p.notes || "",
    ]
      .filter(Boolean)
      .join(" | ");

    onRequestConfirm({
      title: "Add CRM Contact to Google Contacts",
      description: `Save "${p.fullName}" to your Google Contacts with their phone, email, and outreach status?`,
      confirmLabel: "Save to Contacts",
      onConfirm: async () => {
        setBusy(true);
        try {
          const created = await createGoogleContact(accessToken, {
            fullName: p.fullName,
            email: p.email,
            phone: p.phone,
            organization: label,
            notes: summaryNote,
          });
          setContacts((prev) => [created, ...prev]);
          onFeedback({
            type: "ok",
            text: `Saved "${created.displayName}" from CRM to Google Contacts.`,
          });
        } catch (err) {
          onError(err, "Could not save CRM contact.");
        } finally {
          setBusy(false);
        }
      },
    });
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* Left column: Add Contact + CRM Sync */}
      <div className="lg:col-span-5 space-y-5">
        <form
          onSubmit={handleAddContact}
          className="bg-white border border-[#E6EAF0] rounded-2xl p-5 space-y-3.5"
        >
          <h3 className="text-base font-bold text-[#212E61] flex items-center gap-2">
            <UserPlus size={18} />
            Add Outreach Contact
          </h3>
          <div>
            <label className="block text-xs font-semibold text-[#667085] mb-1">Full Name *</label>
            <input
              type="text"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="e.g., Adaora Nwosu"
              className="w-full h-10 px-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-sm"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label className="block text-xs font-semibold text-[#667085] mb-1">Phone / WhatsApp</label>
              <input
                type="text"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+234..."
                className="w-full h-10 px-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#667085] mb-1">Email</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@example.com"
                className="w-full h-10 px-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-xs"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#667085] mb-1">Group / Label</label>
            <input
              type="text"
              value={organization}
              onChange={(e) => setOrganization(e.target.value)}
              placeholder="VACS Family Lead / Creator Outreach"
              className="w-full h-10 px-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-xs"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#667085] mb-1">
              Reach-Out Note &amp; Follow-Up
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g., Called Jan 2 — follow up Friday..."
              className="w-full p-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-xs"
            />
          </div>
          <Button
            type="submit"
            disabled={busy}
            className="w-full h-11 rounded-xl bg-[#212E61] hover:bg-[#1A2550] text-white text-xs font-semibold gap-2"
          >
            <Plus size={15} />
            Save to Google Contacts
          </Button>
        </form>

        {/* Push from CRM */}
        <div className="bg-white border border-[#E6EAF0] rounded-2xl p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-[#212E61] flex items-center gap-2">
              <UserCheck size={16} />
              Save from VACS CRM
            </h3>
            <Button
              type="button"
              variant="outline"
              disabled={crmLoading}
              onClick={handleLoadCrmProspects}
              className="h-8 px-3 rounded-lg text-xs font-semibold"
            >
              {crmLoading ? "Loading..." : "Load CRM"}
            </Button>
          </div>
          {crmProspects.length === 0 ? (
            <p className="text-xs text-[#667085]">
              Click <strong>Load CRM</strong> to copy any family lead or creator prospect into Google Contacts.
            </p>
          ) : (
            <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
              {crmProspects.slice(0, 30).map((p) => (
                <div
                  key={p.id}
                  className="p-2.5 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-[#212E61] truncate">{p.fullName}</p>
                    <p className="text-[11px] text-[#667085] truncate">
                      {p.outreachStatus || p.stage || "Lead"}
                      {p.phone ? ` · ${p.phone}` : ""}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => confirmPushCrmToContacts(p)}
                    className="px-2.5 h-8 rounded-lg bg-[#212E61] text-white text-[11px] font-semibold shrink-0 cursor-pointer"
                  >
                    Save
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Right column: Google Contacts list + Outreach Notes */}
      <div className="lg:col-span-7 space-y-4">
        <div className="bg-white border border-[#E6EAF0] rounded-2xl p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E6EAF0] pb-4">
            <div>
              <h3 className="text-lg font-bold text-[#212E61]">
                Google Contacts ({filteredContacts.length})
              </h3>
              <p className="text-xs text-[#667085]">
                Click any contact to view or update reach-out notes
              </p>
            </div>
            <Button
              type="button"
              variant="outline"
              disabled={loading}
              onClick={loadContacts}
              className="h-9 px-3 rounded-lg text-xs font-semibold gap-1.5"
            >
              <RefreshCw size={13} className={loading ? "animate-spin" : ""} />
              Refresh
            </Button>
          </div>

          <div className="relative">
            <Search size={15} className="absolute left-3.5 top-3 text-[#667085]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, phone, email, or notes..."
              className="w-full h-10 pl-9 pr-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-sm"
            />
          </div>

          {loading ? (
            <div className="p-8 text-center text-sm text-[#667085]">
              Loading your Google Contacts...
            </div>
          ) : filteredContacts.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#CBD5E1] bg-[#F8FAFC] p-10 text-center space-y-1.5">
              <Users size={26} className="mx-auto text-[#212E61]" />
              <p className="text-sm font-semibold text-[#212E61]">No contacts match</p>
              <p className="text-xs text-[#667085]">
                Add a contact on the left or copy a prospect from VACS CRM.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5 max-h-[380px] overflow-y-auto pr-1">
              {filteredContacts.map((c) => {
                const isSelected = selectedContact?.resourceName === c.resourceName;
                return (
                  <div
                    key={c.resourceName}
                    onClick={() => setSelectedResourceName(c.resourceName)}
                    className={`rounded-xl border p-3.5 cursor-pointer transition-colors space-y-1.5 ${
                      isSelected
                        ? "bg-[#EEF6F6] border-[#212E61]"
                        : "bg-[#F7F8FA] border-[#E6EAF0] hover:border-[#212E61]/40"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-[#212E61] truncate">{c.displayName}</p>
                        {c.organization && (
                          <p className="text-[11px] font-semibold text-[#0F4C5C]">{c.organization}</p>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          confirmRemoveContact(c);
                        }}
                        className="p-1.5 rounded-lg text-[#667085] hover:text-[#991B1B] hover:bg-white cursor-pointer"
                        title="Delete contact"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                    <div className="flex flex-wrap gap-3 text-xs text-[#475569]">
                      {c.phone && (
                        <span className="inline-flex items-center gap-1">
                          <Phone size={12} /> {c.phone}
                        </span>
                      )}
                      {c.email && (
                        <span className="inline-flex items-center gap-1">
                          <Mail size={12} /> {c.email}
                        </span>
                      )}
                    </div>
                    {c.notes && (
                      <p className="text-xs text-[#667085] line-clamp-2">{c.notes}</p>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {selectedContact && (
            <div className="pt-4 border-t border-[#E6EAF0] space-y-2.5">
              <p className="text-xs font-bold text-[#212E61]">
                Outreach Notes for {selectedContact.displayName}
              </p>
              <textarea
                rows={3}
                value={draftNotes}
                onChange={(e) => setDraftNotes(e.target.value)}
                placeholder="Write who you spoke with, outcome, and next follow-up date..."
                className="w-full p-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-xs"
              />
              <Button
                type="button"
                disabled={busy}
                onClick={handleSaveNotes}
                className="h-10 px-4 rounded-xl bg-[#212E61] hover:bg-[#1A2550] text-white text-xs font-semibold"
              >
                Save Outreach Notes
              </Button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
