import React, { useState, useEffect } from "react";
import {
  collection,
  query,
  where,
  onSnapshot,
  setDoc,
  doc,
  serverTimestamp,
  deleteDoc,
  updateDoc,
} from "firebase/firestore";
import { createUserWithEmailAndPassword, getAuth } from "firebase/auth";
import { getApps, initializeApp } from "firebase/app";
import { auth, db, handleFirestoreError, OperationType, firebaseConfig } from "../../lib/firebase";
import {
  UserPlus,
  ShieldCheck,
  Mail,
  Lock,
  BadgeCheck,
  Phone,
  MapPin,
  Search,
  Trash2,
  Ban,
  Loader2,
} from "lucide-react";
import { Button } from "../../components/ui/Button";
import { cn } from "../../lib/utils";

// Secondary Firebase app to create users without logging out the current admin
const secondaryApp = getApps().find((a) => a.name === "SecondaryApp") || initializeApp(firebaseConfig, "SecondaryApp");
const secondaryAuth = getAuth(secondaryApp);

export default function RNSupervisorManager() {
  const [supervisors, setSupervisors] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [fetchLoading, setFetchLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const [formData, setFormData] = useState({
    fullName: "",
    email: "",
    password: "",
    licenseNumber: "",
    phone: "",
    region: "",
  });

  const [message, setMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

  useEffect(() => {
    const q = query(collection(db, "users"), where("role", "==", "RN"));
    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const data = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
        setSupervisors(data);
        setFetchLoading(false);
      },
      (error) => {
        console.warn("RN fetch warning:", error.message);
        setFetchLoading(false);
      }
    );
    return unsubscribe;
  }, []);

  const handleCreateSupervisor = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setMessage(null);

    try {
      const userCredential = await createUserWithEmailAndPassword(
        secondaryAuth,
        formData.email,
        formData.password
      );
      const user = userCredential.user;
      const normalizedRegion = formData.region.toLowerCase();
      const branchId = normalizedRegion.includes("lagos")
        ? "lagos"
        : normalizedRegion.includes("abuja")
          ? "abuja"
          : "owerri";

      await setDoc(doc(db, "users", user.uid), {
        uid: user.uid,
        fullName: formData.fullName,
        email: formData.email,
        role: "RN",
        branchId,
        licenseNumber: formData.licenseNumber,
        phone: formData.phone,
        region: formData.region || "Owerri HQ",
        verificationStatus: "VERIFIED",
        status: "active",
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
        allAccessGranted: true,
      });

      await secondaryAuth.signOut();
      setFormData({
        fullName: "",
        email: "",
        password: "",
        licenseNumber: "",
        phone: "",
        region: "",
      });

      setMessage({ type: "success", text: "RN Supervisor account created and saved." });
    } catch (error: any) {
      console.error(error);
      setMessage({ type: "error", text: error.message || "Could not create RN account." });
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteSupervisor = async (id: string) => {
    try {
      const target = supervisors.find((s) => s.id === id);
      const targetEmail = String(target?.email || "").toLowerCase().trim();
      if (
        targetEmail === "princewill.iwuoha@gmail.com" ||
        id === auth.currentUser?.uid ||
        id === "admin-1"
      ) {
        setMessage({ type: "error", text: "The primary Super Admin (CEO) account cannot be deleted." });
        setConfirmDeleteId(null);
        return;
      }
      await deleteDoc(doc(db, "users", id));
      const unameKey = String(target?.usernameKey || target?.username || "").toLowerCase().trim();
      const refCode = String(target?.referralCode || "").toUpperCase().trim();
      if (unameKey) await deleteDoc(doc(db, "usernames", unameKey)).catch(() => {});
      if (refCode) await deleteDoc(doc(db, "referralCodes", refCode)).catch(() => {});
      await deleteDoc(doc(db, "user_certifications", id)).catch(() => {});
      const idToken = await auth.currentUser?.getIdToken().catch(() => null);
      if (idToken) {
        await fetch(
          `/api/superadmin/users/${encodeURIComponent(id)}?email=${encodeURIComponent(targetEmail)}`,
          {
            method: "DELETE",
            headers: { Authorization: `Bearer ${idToken}` },
          }
        ).catch(() => {});
      }
      setConfirmDeleteId(null);
      setMessage({ type: "success", text: "RN Supervisor account removed from VACS records." });
    } catch (error: any) {
      handleFirestoreError(error, OperationType.DELETE, `users/${id}`);
      setMessage({ type: "error", text: "Could not remove supervisor. Only the Super Admin (CEO) can delete accounts." });
    }
  };

  const handleToggleStatus = async (id: string, currentStatus: string) => {
    const newStatus = currentStatus === "active" ? "deactivated" : "active";
    try {
      await updateDoc(doc(db, "users", id), { status: newStatus });
      setMessage({ type: "success", text: `Supervisor status changed to ${newStatus}.` });
    } catch (error: any) {
      handleFirestoreError(error, OperationType.UPDATE, `users/${id}`);
    }
  };

  const filteredSupervisors = supervisors.filter(
    (s) =>
      s.fullName?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      s.email?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      s.licenseNumber?.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div className="space-y-8 pb-16 font-sans">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#212E61] tracking-tight">
            RN Supervisors
          </h1>
          <p className="text-xs font-semibold uppercase tracking-wider text-[#86602B] mt-1">
            Nursing Oversight Team
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        <div className="lg:col-span-1">
          <div className="bg-white rounded-2xl border border-[#E6EAF0] p-6 shadow-xs">
            <div className="flex items-center gap-3 mb-6">
              <div className="w-10 h-10 bg-[#EEF6F6] text-[#212E61] rounded-xl flex items-center justify-center">
                <UserPlus size={20} />
              </div>
              <h3 className="text-lg font-bold text-[#212E61]">Add RN Supervisor</h3>
            </div>

            <form onSubmit={handleCreateSupervisor} className="space-y-4">
              {[
                { id: "fullName", label: "Full Name", type: "text", icon: ShieldCheck, placeholder: "RN Chidinma Eze" },
                { id: "email", label: "Work Email", type: "email", icon: Mail, placeholder: "rn.name@visitingangels.com.ng" },
                { id: "password", label: "Temporary Password", type: "password", icon: Lock, placeholder: "••••••••" },
                { id: "licenseNumber", label: "RN License Number", type: "text", icon: BadgeCheck, placeholder: "RN-NG-120044" },
                { id: "phone", label: "Contact Phone", type: "tel", icon: Phone, placeholder: "+234 806 214 6613" },
                { id: "region", label: "Assigned Branch", type: "text", icon: MapPin, placeholder: "Owerri HQ" },
              ].map((field) => (
                <div key={field.id} className="space-y-1.5">
                  <label className="block text-xs font-semibold text-[#667085]">{field.label}</label>
                  <div className="relative group">
                    <div className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#667085] group-focus-within:text-[#212E61] transition-colors duration-150">
                      <field.icon size={16} />
                    </div>
                    <input
                      type={field.type}
                      required={field.id !== "region"}
                      value={(formData as any)[field.id]}
                      onChange={(e) => setFormData({ ...formData, [field.id]: e.target.value })}
                      className="w-full h-11 bg-[#F7F8FA] border border-[#E6EAF0] rounded-xl pl-10 pr-4 text-sm font-medium text-[#263044] focus:bg-white focus:border-[#212E61] outline-none transition-colors duration-150 placeholder:text-[#667085]/60"
                      placeholder={field.placeholder}
                    />
                  </div>
                </div>
              ))}

              <Button type="submit" disabled={loading} className="w-full rounded-xl mt-2">
                {loading ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Creating Account...
                  </>
                ) : (
                  "Register Supervisor"
                )}
              </Button>

              {message && (
                <div
                  className={`mt-3 p-3.5 rounded-xl text-xs font-semibold border ${
                    message.type === "success"
                      ? "bg-[#D1FAE5] border-[#A7F3D0] text-[#065F46]"
                      : "bg-[#FEE2E2] border-[#FECACA] text-[#991B1B]"
                  }`}
                >
                  {message.text}
                </div>
              )}
            </form>
          </div>
        </div>

        <div className="lg:col-span-2">
          <div className="bg-white rounded-2xl border border-[#E6EAF0] overflow-hidden shadow-xs">
            <div className="p-5 border-b border-[#E6EAF0] flex flex-col md:flex-row md:items-center justify-between gap-4">
              <h3 className="text-lg font-bold text-[#212E61]">Active RN Supervisors</h3>
              <div className="relative w-full md:w-72">
                <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#667085]" size={16} />
                <input
                  type="text"
                  placeholder="Search nurses..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="w-full h-10 bg-[#F7F8FA] border border-[#E6EAF0] rounded-xl pl-10 pr-4 text-xs font-medium text-[#263044] outline-none focus:bg-white focus:border-[#212E61] transition-colors duration-150"
                />
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[#F7F8FA] border-b border-[#E6EAF0]">
                    <th className="px-6 py-3.5 text-xs font-semibold text-[#667085]">Nurse</th>
                    <th className="px-6 py-3.5 text-xs font-semibold text-[#667085]">License</th>
                    <th className="px-6 py-3.5 text-xs font-semibold text-[#667085]">Branch</th>
                    <th className="px-6 py-3.5 text-xs font-semibold text-[#667085]">Status</th>
                    <th className="px-6 py-3.5 text-xs font-semibold text-[#667085] text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E6EAF0]">
                  {fetchLoading ? (
                    [1, 2, 3].map((i) => (
                      <tr key={i}>
                        <td colSpan={5} className="px-6 py-5 h-16 bg-[#F7F8FA]/50" />
                      </tr>
                    ))
                  ) : filteredSupervisors.length > 0 ? (
                    filteredSupervisors.map((s) => (
                      <tr key={s.id} className="hover:bg-[#F7F8FA] transition-colors duration-150">
                        <td className="px-6 py-4">
                          <div className="flex items-center gap-3">
                            <div className="w-10 h-10 rounded-full bg-[#EEF6F6] text-[#212E61] flex items-center justify-center text-xs font-bold shrink-0">
                              {s.fullName
                                ?.split(" ")
                                .map((n: string) => n[0])
                                .join("")
                                .slice(0, 2)
                                .toUpperCase()}
                            </div>
                            <div className="min-w-0">
                              <p className="text-sm font-bold text-[#212E61] truncate">{s.fullName}</p>
                              <p className="text-xs text-[#667085] truncate">{s.email}</p>
                            </div>
                          </div>
                        </td>
                        <td className="px-6 py-4">
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-[#F7F8FA] border border-[#E6EAF0] text-[#263044] rounded-md text-xs font-semibold">
                            <BadgeCheck size={12} className="text-[#86602B]" /> {s.licenseNumber || "Pending"}
                          </span>
                        </td>
                        <td className="px-6 py-4">
                          <div className="flex items-center gap-1.5 text-xs font-semibold text-[#667085]">
                            <MapPin size={13} className="text-[#212E61]" />
                            {s.region || "Owerri HQ"}
                          </div>
                        </td>
                        <td className="px-6 py-4">
                          <span
                            className={cn(
                              "px-2.5 py-1 rounded-md text-xs font-semibold border",
                              s.status === "active"
                                ? "bg-[#D1FAE5] text-[#065F46] border-[#A7F3D0]"
                                : "bg-[#FEE2E2] text-[#991B1B] border-[#FECACA]"
                            )}
                          >
                            {s.status === "active" ? "Active" : "Paused"}
                          </span>
                        </td>
                        <td className="px-6 py-4 text-right">
                          <div className="flex justify-end items-center gap-2">
                            <button
                              type="button"
                              onClick={() => handleToggleStatus(s.id, s.status)}
                              className={cn(
                                "w-9 h-9 rounded-lg flex items-center justify-center transition-colors duration-150 cursor-pointer",
                                s.status === "active"
                                  ? "hover:bg-[#FEF3C7] text-[#667085] hover:text-[#92400E]"
                                  : "hover:bg-[#D1FAE5] text-[#667085] hover:text-[#065F46]"
                              )}
                              title={s.status === "active" ? "Pause Supervisor" : "Activate Supervisor"}
                            >
                              <Ban size={15} />
                            </button>
                            {confirmDeleteId === s.id ? (
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => handleDeleteSupervisor(s.id)}
                                  className="px-2.5 h-8 rounded-lg bg-[#991B1B] text-white text-xs font-semibold cursor-pointer"
                                >
                                  Confirm
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(null)}
                                  className="px-2 h-8 rounded-lg bg-[#F7F8FA] text-[#667085] text-xs font-semibold cursor-pointer"
                                >
                                  Cancel
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(s.id)}
                                className="w-9 h-9 rounded-lg hover:bg-[#FEE2E2] text-[#667085] hover:text-[#991B1B] flex items-center justify-center transition-colors duration-150 cursor-pointer"
                                title="Remove Supervisor"
                              >
                                <Trash2 size={15} />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={5} className="px-6 py-16 text-center text-sm font-medium text-[#667085]">
                        No RN Supervisors added yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
