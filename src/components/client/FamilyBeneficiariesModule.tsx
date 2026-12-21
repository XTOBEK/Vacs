import { useState, type FormEvent } from "react";
import {
  Users,
  Plus,
  CheckCircle2,
  Mail,
  Trash2,
  ShieldCheck,
  MapPin,
  Phone,
  X,
  KeyRound,
  Copy,
  Check,
  UserCheck,
  Crosshair,
} from "lucide-react";
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  setDoc,
  updateDoc,
} from "firebase/firestore";
import { deleteApp, initializeApp } from "firebase/app";
import { createUserWithEmailAndPassword, getAuth } from "firebase/auth";
import { auth, db, firebaseConfig } from "../../lib/firebase";
import { getAuthenticatedHeaders } from "../../lib/rbac";
import { Button } from "../ui/Button";
import { cn } from "../../lib/utils";
import { GeoFenceMapCard } from "../care/GeoFenceMapCard";
import {
  DEFAULT_GEOFENCE_RADIUS_METERS,
  type GeoCoordinates,
} from "../../lib/geofencing";

interface IssuedAccountSummary {
  fullName: string;
  username: string;
  email: string;
  tempPassword: string;
  emailStatus: string;
}

export function FamilyBeneficiariesModule({
  user,
  beneficiaries,
  selectedBeneficiaryId,
  onSelectBeneficiary,
}: {
  user: any;
  beneficiaries: any[];
  selectedBeneficiaryId: string;
  onSelectBeneficiary: (id: string) => void;
}) {
  const uid = auth.currentUser?.uid || user?.uid;
  const [showAdd, setShowAdd] = useState(false);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [issuedAccount, setIssuedAccount] = useState<IssuedAccountSummary | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [form, setForm] = useState({
    fullName: "",
    recipientEmail: "",
    createPortalAccount: true,
    relationship: "Parent",
    age: "",
    address: "",
    phone: "",
    serviceTier: "TIER_1",
    careNeedsSummary: "",
  });
  const defaultBranchCoords: GeoCoordinates =
    String(user?.branchId || "owerri").toLowerCase() === "lagos"
      ? { lat: 6.4541, lng: 3.4346 }
      : String(user?.branchId || "owerri").toLowerCase() === "abuja"
      ? { lat: 9.0765, lng: 7.3986 }
      : { lat: 5.4891, lng: 7.0176 };
  const [newPinCoords, setNewPinCoords] = useState<GeoCoordinates>(defaultBranchCoords);
  const [newPinRadius, setNewPinRadius] = useState<number>(DEFAULT_GEOFENCE_RADIUS_METERS);
  const [editingPinBen, setEditingPinBen] = useState<any | null>(null);
  const [editPinCoords, setEditPinCoords] = useState<GeoCoordinates>(defaultBranchCoords);
  const [editPinRadius, setEditPinRadius] = useState<number>(DEFAULT_GEOFENCE_RADIUS_METERS);
  const [editPinAddress, setEditPinAddress] = useState<string>("");
  const [savingPin, setSavingPin] = useState(false);

  const handleUseCurrentGps = (target: "new" | "edit") => {
    if (!navigator.geolocation) {
      setNotice("GPS is not supported on this browser. Tap the map to drop the home pin.");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const coords: GeoCoordinates = {
          lat: Number(pos.coords.latitude.toFixed(6)),
          lng: Number(pos.coords.longitude.toFixed(6)),
        };
        if (target === "new") setNewPinCoords(coords);
        else setEditPinCoords(coords);
      },
      () => {
        setNotice("Location access was blocked. Tap anywhere on the map to move the pin.");
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const handleOpenEditPin = (b: any) => {
    const existing = b?.geoFence || b?.homeLocation;
    setEditingPinBen(b);
    setEditPinCoords(
      existing && typeof existing.lat === "number" && typeof existing.lng === "number"
        ? { lat: existing.lat, lng: existing.lng }
        : defaultBranchCoords
    );
    setEditPinRadius(Number(existing?.radiusMeters) || DEFAULT_GEOFENCE_RADIUS_METERS);
    setEditPinAddress(String(existing?.addressLabel || b?.address || ""));
  };

  const handleSaveEditPin = async () => {
    if (!editingPinBen?.id) return;
    setSavingPin(true);
    try {
      const geoFence = {
        lat: editPinCoords.lat,
        lng: editPinCoords.lng,
        radiusMeters: editPinRadius,
        addressLabel: editPinAddress.trim() || editingPinBen.address || "Verified Home Pin",
        source: "CLIENT_VERIFIED",
        updatedAtIso: new Date().toISOString(),
      };
      await updateDoc(doc(db, "beneficiaries", editingPinBen.id), {
        geoFence,
        address: editPinAddress.trim() || editingPinBen.address || "",
        updatedAtIso: new Date().toISOString(),
      });
      setNotice(`Home coordinate pin saved for ${editingPinBen.fullName}.`);
      setEditingPinBen(null);
    } catch (err: any) {
      setNotice(err?.message || "Could not save home pin right now.");
    } finally {
      setSavingPin(false);
    }
  };

  const handleCopy = async (key: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  const provisionSecondaryFirebaseAccount = async ({
    recipientEmail,
    tempPassword,
    username,
    fullName,
    phone,
    address,
    branchId,
  }: {
    recipientEmail: string;
    tempPassword: string;
    username: string;
    fullName: string;
    phone: string;
    address: string;
    branchId: string;
  }): Promise<string> => {
    const tempAppName = `vacs-recipient-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const secondaryApp = initializeApp(firebaseConfig, tempAppName);
    const secondaryAuth = getAuth(secondaryApp);
    try {
      const cred = await createUserWithEmailAndPassword(
        secondaryAuth,
        recipientEmail,
        tempPassword
      );
      const recipientUid = cred.user.uid;
      const nowIso = new Date().toISOString();

      await setDoc(
        doc(db, "users", recipientUid),
        {
          uid: recipientUid,
          email: recipientEmail,
          username,
          fullName,
          phone,
          address,
          role: "CLIENT",
          subRole: "CARE_RECIPIENT",
          status: "active",
          branchId,
          familyManagerUid: uid,
          mustChangePassword: true,
          accountRef: `VACS-${recipientUid.slice(-6).toUpperCase()}`,
          createdAt: nowIso,
          updatedAt: nowIso,
        },
        { merge: true }
      );

      await secondaryAuth.signOut().catch(() => {});
      return recipientUid;
    } catch (err: any) {
      if (err?.code === "auth/email-already-in-use") {
        // Fallback: account already has Firebase Auth login; server check-provisioned handles sign-in sync
        return "";
      }
      throw err;
    } finally {
      await deleteApp(secondaryApp).catch(() => {});
    }
  };

  const handleAdd = async (e: FormEvent) => {
    e.preventDefault();
    if (!uid || !form.fullName.trim()) return;

    const cleanRecipientEmail = form.recipientEmail.trim().toLowerCase();
    if (form.createPortalAccount && (!cleanRecipientEmail || !cleanRecipientEmail.includes("@"))) {
      setNotice("Please enter the care recipient's email address so we can send their username and temporary password.");
      return;
    }

    setSaving(true);
    setNotice(null);
    setIssuedAccount(null);

    try {
      const nowIso = new Date().toISOString();
      const fullName = form.fullName.trim();
      const branchId = user?.branchId || "owerri";
      const familyManagerName =
        user?.fullName || user?.full_name || user?.email || "Family Care Manager";

      let careRecipientUid = "";
      let careRecipientUsername = "";
      let tempPassword = "";
      let emailStatus = "";

      if (form.createPortalAccount && cleanRecipientEmail) {
        const headers = await getAuthenticatedHeaders();
        const provRes = await fetch("/api/family/beneficiaries/provision-account", {
          method: "POST",
          headers,
          body: JSON.stringify({
            fullName,
            recipientEmail: cleanRecipientEmail,
            phone: form.phone.trim(),
            address: form.address.trim(),
            branchId,
            familyManagerName,
          }),
        });
        const provData = await provRes.json();
        if (!provRes.ok || !provData?.success) {
          throw new Error(provData?.error || "Could not create care recipient login details.");
        }

        careRecipientUsername = provData.username;
        tempPassword = provData.tempPassword;
        emailStatus = provData?.emailResult?.status || "QUEUED";

        const fbUid = await provisionSecondaryFirebaseAccount({
          recipientEmail: cleanRecipientEmail,
          tempPassword,
          username: careRecipientUsername,
          fullName,
          phone: form.phone.trim(),
          address: form.address.trim(),
          branchId,
        }).catch(() => "");

        careRecipientUid = fbUid || provData.accountId || "";
      }

      const accountRef = `VACS-BEN-${Date.now().toString().slice(-6)}`;
      const beneficiaryPayload = {
        fullName,
        relationship: form.relationship,
        age: form.age ? Number(form.age) : null,
        address: form.address.trim(),
        phone: form.phone.trim(),
        serviceTier: form.serviceTier,
        careNeedsSummary: form.careNeedsSummary.trim(),
        status: "PENDING_ONBOARDING",
        familyManagerUid: uid,
        familyManagerName,
        recipientUid: careRecipientUid,
        careRecipientUid,
        careRecipientEmail: cleanRecipientEmail,
        careRecipientUsername,
        branchId,
        accountRef,
        geoFence: {
          lat: newPinCoords.lat,
          lng: newPinCoords.lng,
          radiusMeters: newPinRadius,
          addressLabel: form.address.trim() || "Verified Home Pin",
          source: "CLIENT_VERIFIED",
          updatedAtIso: nowIso,
        },
        authorizedUids: careRecipientUid ? [uid, careRecipientUid] : [uid],
        createdAtIso: nowIso,
        updatedAtIso: nowIso,
      };

      const docRef = await addDoc(collection(db, "beneficiaries"), beneficiaryPayload);

      // Sync to backend SQLite so Family Manager & Care Recipient API queries stay aligned
      try {
        const headers = await getAuthenticatedHeaders();
        await fetch("/api/family/beneficiaries", {
          method: "POST",
          headers,
          body: JSON.stringify({
            id: docRef.id,
            ...beneficiaryPayload,
          }),
        });
      } catch {
        // non-blocking backend mirror
      }

      // Send welcome & confirmation notifications inside portal
      if (careRecipientUid) {
        try {
          await addDoc(collection(db, "notifications"), {
            userId: careRecipientUid,
            type: "WELCOME_CARE_RECIPIENT",
            title: "Welcome to VACS Care Portal",
            message: `${familyManagerName} added you to VACS. Your username is @${careRecipientUsername}. Please set your own password to keep your account safe.`,
            text: `${familyManagerName} added you to VACS. Your username is @${careRecipientUsername}.`,
            branchId,
            read: false,
            createdAt: nowIso,
          });
        } catch {
          // non-blocking
        }
      }

      try {
        await addDoc(collection(db, "notifications"), {
          userId: uid,
          type: "BENEFICIARY_ADDED",
          title: `Care Account Ready: ${fullName}`,
          message: careRecipientUsername
            ? `Login username @${careRecipientUsername} and a temporary password were prepared for ${cleanRecipientEmail}.`
            : `${fullName} was added to your beneficiaries list.`,
          text: careRecipientUsername
            ? `Login username @${careRecipientUsername} and temporary password sent to ${cleanRecipientEmail}.`
            : `${fullName} was added to your beneficiaries list.`,
          branchId,
          read: false,
          createdAt: nowIso,
        });
      } catch {
        // non-blocking
      }

      onSelectBeneficiary(docRef.id);

      if (careRecipientUsername && tempPassword) {
        setIssuedAccount({
          fullName,
          username: careRecipientUsername,
          email: cleanRecipientEmail,
          tempPassword,
          emailStatus,
        });
      } else {
        setNotice("Beneficiary added. Our team will confirm their home care plan shortly.");
      }

      setForm({
        fullName: "",
        recipientEmail: "",
        createPortalAccount: true,
        relationship: "Parent",
        age: "",
        address: "",
        phone: "",
        serviceTier: "TIER_1",
        careNeedsSummary: "",
      });
      setShowAdd(false);
    } catch (err: any) {
      setNotice(err?.message || "Could not add beneficiary right now.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6 font-sans">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-[#212E61] tracking-tight">My Beneficiaries</h2>
          <p className="text-sm text-[#667085] mt-1">
            Switch between loved ones receiving care or create their Care Recipient sign-in account.
          </p>
        </div>
        <Button onClick={() => setShowAdd(true)} className="bg-[#212E61] hover:bg-[#19234B] text-white">
          <Plus size={16} />
          <span>Add Beneficiary</span>
        </Button>
      </div>

      {issuedAccount && (
        <div className="p-5 rounded-2xl bg-[#EEF6F6] border border-[#A3C7CF] space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-[#212E61] text-[#CEA663] flex items-center justify-center shrink-0">
                <KeyRound size={18} />
              </div>
              <div>
                <h3 className="text-sm font-bold text-[#212E61]">
                  Care Recipient Account Created for {issuedAccount.fullName}
                </h3>
                <p className="text-xs text-[#475569]">
                  {issuedAccount.emailStatus === "SENT"
                    ? `Sign-in details emailed to ${issuedAccount.email}.`
                    : `Sign-in details queued for ${issuedAccount.email}. You can also share them directly below.`}
                  {" "}They will be prompted to set a new password upon sign-in.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setIssuedAccount(null)}
              className="p-1.5 rounded-lg hover:bg-black/5 text-[#475569]"
              aria-label="Dismiss account credentials banner"
            >
              <X size={16} />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="bg-white rounded-xl border border-[#E6EAF0] p-3 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-[11px] font-semibold text-[#667085]">Auto Username (First Name)</p>
                <p className="text-sm font-bold text-[#212E61] truncate">@{issuedAccount.username}</p>
              </div>
              <button
                type="button"
                onClick={() => handleCopy("username", issuedAccount.username)}
                className="px-2.5 py-1.5 rounded-lg bg-[#F7F8FA] hover:bg-[#E6EAF0] text-xs font-semibold text-[#212E61] inline-flex items-center gap-1 shrink-0"
              >
                {copiedKey === "username" ? <Check size={13} /> : <Copy size={13} />}
                <span>{copiedKey === "username" ? "Copied" : "Copy"}</span>
              </button>
            </div>

            <div className="bg-white rounded-xl border border-[#E6EAF0] p-3 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-[11px] font-semibold text-[#667085]">Temporary Password</p>
                <p className="text-sm font-mono font-bold text-[#212E61] truncate">{issuedAccount.tempPassword}</p>
              </div>
              <button
                type="button"
                onClick={() => handleCopy("password", issuedAccount.tempPassword)}
                className="px-2.5 py-1.5 rounded-lg bg-[#F7F8FA] hover:bg-[#E6EAF0] text-xs font-semibold text-[#212E61] inline-flex items-center gap-1 shrink-0"
              >
                {copiedKey === "password" ? <Check size={13} /> : <Copy size={13} />}
                <span>{copiedKey === "password" ? "Copied" : "Copy"}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {notice && (
        <div className="p-4 rounded-xl bg-[#F7F0E4] border border-[#CEA663]/50 text-sm text-[#86602B] font-medium flex items-center justify-between gap-3">
          <span>{notice}</span>
          <button onClick={() => setNotice(null)} className="p-1 hover:bg-black/5 rounded-lg">
            <X size={15} />
          </button>
        </div>
      )}

      {beneficiaries.length === 0 ? (
        <div className="bg-white border border-[#E6EAF0] rounded-2xl p-10 text-center space-y-3">
          <div className="w-12 h-12 rounded-xl bg-[#F7F8FA] text-[#212E61] flex items-center justify-center mx-auto">
            <Users size={24} />
          </div>
          <h3 className="text-base font-bold text-[#212E61]">No beneficiaries linked yet</h3>
          <p className="text-sm text-[#667085] max-w-md mx-auto">
            Add the person receiving home care to view their visits, care team, and approved reports.
          </p>
          <Button onClick={() => setShowAdd(true)} className="bg-[#212E61] text-white">
            <Plus size={16} />
            <span>Register First Beneficiary</span>
          </Button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {beneficiaries.map((b) => {
            const isSelected = b.id === selectedBeneficiaryId;
            return (
              <div
                key={b.id}
                onClick={() => onSelectBeneficiary(b.id)}
                className={cn(
                  "bg-white rounded-2xl p-5 border cursor-pointer transition-all space-y-4",
                  isSelected
                    ? "border-[#CEA663] ring-2 ring-[#CEA663]/25 shadow-sm"
                    : "border-[#E6EAF0] hover:border-[#212E61]/30"
                )}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-base font-bold text-[#212E61] truncate">{b.fullName}</p>
                    <p className="text-xs text-[#667085] mt-0.5">
                      {b.relationship || "Beneficiary"}
                      {b.age ? ` • ${b.age} yrs` : ""}
                    </p>
                  </div>
                  <span
                    className={cn(
                      "px-2.5 py-1 rounded-full text-[11px] font-bold shrink-0",
                      b.status === "ACTIVE" || b.status === "ACTIVE_CARE"
                        ? "bg-[#D1FAE5] text-[#065F46]"
                        : b.status === "PAUSED"
                        ? "bg-[#FEF3C7] text-[#92400E]"
                        : "bg-[#F7F8FA] text-[#475569]"
                    )}
                  >
                    {String(b.status || "ACTIVE").replace(/_/g, " ")}
                  </span>
                </div>
                <div className="space-y-1.5 text-xs text-[#475569]">
                  {b.careRecipientUsername && (
                    <p className="flex items-center gap-2 font-semibold text-[#212E61]">
                      <UserCheck size={13} className="text-[#065F46] shrink-0" />
                      <span className="truncate">Portal Username: @{b.careRecipientUsername}</span>
                    </p>
                  )}
                  {b.careRecipientEmail && (
                    <p className="flex items-center gap-2 truncate">
                      <Mail size={13} className="text-[#212E61] shrink-0" />
                      <span className="truncate">{b.careRecipientEmail}</span>
                    </p>
                  )}
                  {b.address && (
                    <p className="flex items-center gap-2 truncate">
                      <MapPin size={13} className="text-[#86602B] shrink-0" />
                      <span className="truncate">{b.address}</span>
                    </p>
                  )}
                  {b.phone && (
                    <p className="flex items-center gap-2">
                      <Phone size={13} className="text-[#212E61] shrink-0" />
                      <span>{b.phone}</span>
                    </p>
                  )}
                  {b.geoFence && typeof b.geoFence.lat === "number" ? (
                    <p className="flex items-center gap-2 font-mono text-[11px] text-[#065F46] tabular-nums">
                      <Crosshair size={13} className="shrink-0" />
                      <span className="truncate">
                        Pin: {b.geoFence.lat.toFixed(5)}, {b.geoFence.lng.toFixed(5)} · {b.geoFence.radiusMeters || 150} m
                      </span>
                    </p>
                  ) : (
                    <p className="flex items-center gap-2 text-[11px] text-[#86602B] font-medium">
                      <MapPin size={13} className="shrink-0" />
                      <span>Home map pin not set yet</span>
                    </p>
                  )}
                  {b.accountRef && (
                    <p className="text-[11px] text-[#667085] pt-1">Ref: {b.accountRef}</p>
                  )}
                </div>
                <div className="pt-3 border-t border-[#E6EAF0] flex items-center justify-between gap-2 text-xs font-semibold">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleOpenEditPin(b);
                    }}
                    className="inline-flex items-center gap-1.5 text-[#212E61] hover:text-[#86602B] cursor-pointer"
                  >
                    <MapPin size={13} />
                    <span>{b.geoFence?.lat ? "Move Home Pin" : "Set Home Pin"}</span>
                  </button>
                  <span className={cn("inline-flex items-center gap-1", isSelected ? "text-[#86602B]" : "text-[#667085]")}>
                    {isSelected ? (
                      <>
                        <CheckCircle2 size={14} className="text-[#CEA663]" />
                        <span>Selected</span>
                      </>
                    ) : (
                      "Select"
                    )}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {showAdd && (
        <div className="fixed inset-0 z-50 bg-[#0F172A]/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl border border-[#E6EAF0] w-full max-w-lg p-6 space-y-5 shadow-xl my-8">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-lg font-bold text-[#212E61]">Add a Beneficiary</h3>
                <p className="text-xs text-[#667085]">
                  Register your loved one and automatically email their Care Recipient sign-in details.
                </p>
              </div>
              <button onClick={() => setShowAdd(false)} className="p-2 hover:bg-[#F7F8FA] rounded-xl">
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleAdd} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-[#475569] mb-1">Full Name</label>
                <input
                  required
                  value={form.fullName}
                  onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                  className="w-full h-11 px-3.5 rounded-xl border border-[#E6EAF0] text-sm focus:outline-none focus:border-[#212E61]"
                  placeholder="Enter beneficiary full name"
                />
              </div>

              <div className="p-3.5 rounded-xl bg-[#EEF6F6] border border-[#A3C7CF]/60 space-y-3">
                <label className="flex items-start gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.createPortalAccount}
                    onChange={(e) => setForm({ ...form, createPortalAccount: e.target.checked })}
                    className="mt-0.5 rounded border-[#CBD5E1] text-[#212E61]"
                  />
                  <span className="text-xs font-semibold text-[#212E61] leading-snug">
                    Auto-create a Care Recipient username from their first name &amp; email their temporary password
                  </span>
                </label>

                {form.createPortalAccount && (
                  <div>
                    <label className="block text-xs font-bold text-[#475569] mb-1">
                      Care Recipient Email Address
                    </label>
                    <input
                      type="email"
                      required={form.createPortalAccount}
                      value={form.recipientEmail}
                      onChange={(e) => setForm({ ...form, recipientEmail: e.target.value })}
                      className="w-full h-11 px-3.5 rounded-xl border border-[#E6EAF0] bg-white text-sm focus:outline-none focus:border-[#212E61]"
                      placeholder="recipient@example.com"
                    />
                    <p className="text-[11px] text-[#667085] mt-1">
                      They will receive their username and temporary password by email and set a new password on first sign-in.
                    </p>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-[#475569] mb-1">Relationship</label>
                  <select
                    value={form.relationship}
                    onChange={(e) => setForm({ ...form, relationship: e.target.value })}
                    className="w-full h-11 px-3 rounded-xl border border-[#E6EAF0] text-sm bg-white"
                  >
                    <option value="Parent">Parent</option>
                    <option value="Spouse">Spouse</option>
                    <option value="Grandparent">Grandparent</option>
                    <option value="Sibling">Sibling</option>
                    <option value="Relative">Other Relative</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#475569] mb-1">Age (Optional)</label>
                  <input
                    type="number"
                    min={1}
                    max={120}
                    value={form.age}
                    onChange={(e) => setForm({ ...form, age: e.target.value })}
                    className="w-full h-11 px-3.5 rounded-xl border border-[#E6EAF0] text-sm"
                    placeholder="e.g. 76"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-bold text-[#475569] mb-1">Home Address</label>
                <input
                  required
                  value={form.address}
                  onChange={(e) => setForm({ ...form, address: e.target.value })}
                  className="w-full h-11 px-3.5 rounded-xl border border-[#E6EAF0] text-sm"
                  placeholder="Street, area, and state"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-[#475569] mb-1">Phone Number</label>
                  <input
                    value={form.phone}
                    onChange={(e) => setForm({ ...form, phone: e.target.value })}
                    className="w-full h-11 px-3.5 rounded-xl border border-[#E6EAF0] text-sm"
                    placeholder="+234..."
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#475569] mb-1">Preferred Care Tier</label>
                  <select
                    value={form.serviceTier}
                    onChange={(e) => setForm({ ...form, serviceTier: e.target.value })}
                    className="w-full h-11 px-3 rounded-xl border border-[#E6EAF0] text-sm bg-white"
                  >
                    <option value="TIER_1">Tier 1 — Companion Care</option>
                    <option value="TIER_2">Tier 2 — Personal Care</option>
                    <option value="TIER_3">Tier 3 — Specialized Support</option>
                    <option value="TIER_4">Tier 4 — Complex Home Support</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-bold text-[#475569] mb-1">Daily Support Needs</label>
                <textarea
                  rows={2}
                  value={form.careNeedsSummary}
                  onChange={(e) => setForm({ ...form, careNeedsSummary: e.target.value })}
                  className="w-full p-3 rounded-xl border border-[#E6EAF0] text-sm"
                  placeholder="Meals, walking help, reminders, companionship..."
                />
              </div>
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="text-xs font-bold text-[#475569]">
                    Care Recipient Home Pin (Map Marker)
                  </label>
                  <button
                    type="button"
                    onClick={() => handleUseCurrentGps("new")}
                    className="text-xs font-semibold text-[#212E61] hover:underline inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Crosshair size={13} />
                    <span>Use My Current GPS</span>
                  </button>
                </div>
                <GeoFenceMapCard
                  compact
                  clientName={form.fullName || "New Care Recipient"}
                  clientFence={{
                    lat: newPinCoords.lat,
                    lng: newPinCoords.lng,
                    radiusMeters: newPinRadius,
                    addressLabel: form.address || "Tap map to mark home",
                    source: "CLIENT_VERIFIED",
                  }}
                  editableHomePin
                  onHomePinChange={(coords) => setNewPinCoords(coords)}
                />
                <div className="flex items-center justify-between gap-2 text-[11px] text-[#667085] tabular-nums">
                  <span className="font-mono">
                    {newPinCoords.lat.toFixed(5)}, {newPinCoords.lng.toFixed(5)}
                  </span>
                  <select
                    value={newPinRadius}
                    onChange={(e) => setNewPinRadius(Number(e.target.value))}
                    className="h-8 px-2 rounded-lg border border-[#E6EAF0] bg-white text-xs font-semibold text-[#263044]"
                  >
                    <option value={100}>100 m zone</option>
                    <option value={150}>150 m zone</option>
                    <option value={250}>250 m zone</option>
                    <option value={500}>500 m zone</option>
                  </select>
                </div>
              </div>
              <div className="flex items-center justify-end gap-3 pt-2">
                <Button type="button" variant="outline" onClick={() => setShowAdd(false)}>
                  Cancel
                </Button>
                <Button type="submit" disabled={saving} className="bg-[#212E61] text-white">
                  {saving ? "Creating Account..." : "Save Beneficiary"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {editingPinBen && (
        <div className="fixed inset-0 z-50 bg-[#0F172A]/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl border border-[#E6EAF0] w-full max-w-xl p-6 space-y-4 shadow-xl my-8">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-lg font-bold text-[#212E61]">
                  Home Coordinate Marker: {editingPinBen.fullName}
                </h3>
                <p className="text-xs text-[#667085]">
                  Tap the map to pin the exact house location so caregivers can navigate and verify arrival.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingPinBen(null)}
                className="p-2 hover:bg-[#F7F8FA] rounded-xl cursor-pointer"
                aria-label="Close home pin editor"
              >
                <X size={18} />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-xs font-bold text-[#475569] mb-1">Address / Landmark</label>
                <input
                  value={editPinAddress}
                  onChange={(e) => setEditPinAddress(e.target.value)}
                  placeholder="Street, area, nearest junction"
                  className="w-full h-10 px-3 rounded-xl border border-[#E6EAF0] text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-[#475569] mb-1">Check-In Zone</label>
                <select
                  value={editPinRadius}
                  onChange={(e) => setEditPinRadius(Number(e.target.value))}
                  className="w-full h-10 px-2.5 rounded-xl border border-[#E6EAF0] bg-white text-sm"
                >
                  <option value={100}>100 m</option>
                  <option value={150}>150 m</option>
                  <option value={250}>250 m</option>
                  <option value={500}>500 m</option>
                </select>
              </div>
            </div>

            <div className="flex items-center justify-between text-xs">
              <span className="font-mono text-[#475569] tabular-nums">
                Lat {editPinCoords.lat.toFixed(6)}, Lng {editPinCoords.lng.toFixed(6)}
              </span>
              <button
                type="button"
                onClick={() => handleUseCurrentGps("edit")}
                className="font-semibold text-[#212E61] hover:underline inline-flex items-center gap-1 cursor-pointer"
              >
                <Crosshair size={13} />
                <span>Use My Current GPS</span>
              </button>
            </div>

            <GeoFenceMapCard
              clientName={editingPinBen.fullName}
              clientFence={{
                lat: editPinCoords.lat,
                lng: editPinCoords.lng,
                radiusMeters: editPinRadius,
                addressLabel: editPinAddress || editingPinBen.address || "Home Pin",
                source: "CLIENT_VERIFIED",
              }}
              editableHomePin
              onHomePinChange={(coords) => setEditPinCoords(coords)}
            />

            <div className="flex items-center justify-end gap-3 pt-1">
              <Button type="button" variant="outline" onClick={() => setEditingPinBen(null)}>
                Cancel
              </Button>
              <Button
                type="button"
                disabled={savingPin}
                onClick={handleSaveEditPin}
                className="bg-[#212E61] text-white"
              >
                {savingPin ? "Saving Pin..." : "Save Home Pin"}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export function FamilyAccessModule({
  user,
  relationships,
  beneficiaries,
}: {
  user: any;
  relationships: any[];
  beneficiaries: any[];
}) {
  const uid = auth.currentUser?.uid || user?.uid;
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [permission, setPermission] = useState("VIEW_UPDATES");
  const [beneficiaryId, setBeneficiaryId] = useState(beneficiaries[0]?.id || "");
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const handleInvite = async (e: FormEvent) => {
    e.preventDefault();
    if (!uid || !email.trim()) return;
    setSaving(true);
    setNotice(null);
    try {
      const nowIso = new Date().toISOString();
      await addDoc(collection(db, "client_relationships"), {
        familyManagerUid: uid,
        familyManagerName: user?.fullName || user?.email || "Family Manager",
        invitedEmail: email.trim().toLowerCase(),
        invitedName: name.trim() || email.trim(),
        permission,
        beneficiaryId: beneficiaryId || beneficiaries[0]?.id || uid,
        status: "INVITED",
        createdAtIso: nowIso,
        updatedAtIso: nowIso,
      });
      setEmail("");
      setName("");
      setNotice("Invitation saved. Once they sign in with that email, they can accept access.");
    } catch (err: any) {
      setNotice(err?.message || "Could not create family invitation.");
    } finally {
      setSaving(false);
    }
  };

  const handleRevoke = async (rel: any) => {
    try {
      await updateDoc(doc(db, "client_relationships", rel.id), {
        status: "REVOKED",
        updatedAtIso: new Date().toISOString(),
      });
      setNotice("Access revoked.");
    } catch {
      try {
        await deleteDoc(doc(db, "client_relationships", rel.id));
        setNotice("Invitation removed.");
      } catch (err: any) {
        setNotice(err?.message || "Could not revoke access.");
      }
    }
  };

  return (
    <div className="space-y-6 font-sans">
      <div>
        <h2 className="text-2xl font-bold text-[#212E61] tracking-tight">Family Access</h2>
        <p className="text-sm text-[#667085] mt-1">
          Invite trusted family members to view approved visit updates or help manage billing.
        </p>
      </div>

      {notice && (
        <div className="p-3.5 rounded-xl bg-[#F7F0E4] border border-[#CEA663]/50 text-sm text-[#86602B] font-medium">
          {notice}
        </div>
      )}

      <form
        onSubmit={handleInvite}
        className="bg-white border border-[#E6EAF0] rounded-2xl p-5 grid grid-cols-1 md:grid-cols-4 gap-3 items-end"
      >
        <div>
          <label className="block text-xs font-bold text-[#475569] mb-1">Relative&apos;s Name</label>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Full name"
            className="w-full h-11 px-3 rounded-xl border border-[#E6EAF0] text-sm"
          />
        </div>
        <div>
          <label className="block text-xs font-bold text-[#475569] mb-1">Email Address</label>
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="name@example.com"
            className="w-full h-11 px-3 rounded-xl border border-[#E6EAF0] text-sm"
          />
        </div>
        <div>
          <label className="block text-xs font-bold text-[#475569] mb-1">Permission Level</label>
          <select
            value={permission}
            onChange={(e) => setPermission(e.target.value)}
            className="w-full h-11 px-3 rounded-xl border border-[#E6EAF0] text-sm bg-white"
          >
            <option value="VIEW_UPDATES">View Updates &amp; Schedule</option>
            <option value="BILLING_ACCESS">View Updates &amp; Billing</option>
            <option value="FULL_FAMILY_ACCESS">Full Family Access</option>
          </select>
        </div>
        <Button type="submit" disabled={saving} className="h-11 bg-[#212E61] text-white">
          <Mail size={15} />
          <span>{saving ? "Sending..." : "Invite Relative"}</span>
        </Button>
      </form>

      <div className="bg-white border border-[#E6EAF0] rounded-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E6EAF0] flex items-center gap-2">
          <ShieldCheck size={17} className="text-[#CEA663]" />
          <h3 className="text-sm font-bold text-[#212E61]">Authorized People ({relationships.length})</h3>
        </div>
        {relationships.length === 0 ? (
          <div className="p-8 text-center text-sm text-[#667085]">
            No family members have been invited yet.
          </div>
        ) : (
          <div className="divide-y divide-[#E6EAF0]">
            {relationships.map((rel) => (
              <div key={rel.id} className="px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-bold text-[#212E61]">{rel.invitedName || rel.invitedEmail}</p>
                  <p className="text-xs text-[#667085]">
                    {rel.invitedEmail} • {String(rel.permission || "VIEW_UPDATES").replace(/_/g, " ")}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <span
                    className={cn(
                      "px-2.5 py-1 rounded-full text-[11px] font-bold",
                      rel.status === "ACCEPTED"
                        ? "bg-[#D1FAE5] text-[#065F46]"
                        : rel.status === "REVOKED"
                        ? "bg-[#FEE2E2] text-[#991B1B]"
                        : "bg-[#F7F0E4] text-[#86602B]"
                    )}
                  >
                    {rel.status || "INVITED"}
                  </span>
                  {rel.status !== "REVOKED" && (
                    <button
                      onClick={() => handleRevoke(rel)}
                      className="text-xs font-semibold text-[#991B1B] hover:underline flex items-center gap-1"
                    >
                      <Trash2 size={13} />
                      <span>Revoke</span>
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
