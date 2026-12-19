import { useState, type FormEvent } from "react";
import {
  Users,
  Phone,
  ShieldCheck,
  FileText,
  LifeBuoy,
  Send,
  Settings,
  CheckCircle2,
  ClipboardList,
  Download,
} from "lucide-react";
import { addDoc, collection, doc, updateDoc } from "firebase/firestore";
import { auth, db } from "../../lib/firebase";
import { Button } from "../ui/Button";
import { cn } from "../../lib/utils";

export function ClientCareTeamView({
  caregivers,
  supervisor,
}: {
  caregivers: any[];
  supervisor: any;
}) {
  return (
    <div className="space-y-6 font-sans">
      <div>
        <h2 className="text-2xl font-bold text-[#212E61] tracking-tight">Care Team</h2>
        <p className="text-sm text-[#667085] mt-1">
          The verified caregivers and supervising nurse supporting your home care plan.
        </p>
      </div>

      {supervisor && (
        <div className="bg-[#212E61] text-white rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#CEA663]">
              <ShieldCheck size={14} />
              <span>Supervising Nurse</span>
            </span>
            <p className="text-xl font-bold">{supervisor.fullName || supervisor.full_name || "VACS Registered Nurse"}</p>
            <p className="text-xs text-[#A3C7CF]">Reviews care notes and approves visit reports.</p>
          </div>
          {supervisor.phone && (
            <div className="flex items-center gap-2 px-4 py-2 rounded-xl bg-white/10 text-sm font-semibold">
              <Phone size={15} className="text-[#CEA663]" />
              <span>{supervisor.phone}</span>
            </div>
          )}
        </div>
      )}

      {caregivers.length === 0 ? (
        <div className="bg-white border border-[#E6EAF0] rounded-2xl p-10 text-center space-y-2">
          <Users size={30} className="text-[#A3C7CF] mx-auto" />
          <p className="text-base font-bold text-[#212E61]">No caregivers assigned yet</p>
          <p className="text-sm text-[#667085]">
            Once a caregiver is matched to this care plan, their profile appears here.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {caregivers.map((cg) => (
            <div key={cg.id || cg.uid} className="bg-white border border-[#E6EAF0] rounded-2xl p-5 space-y-3">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-xl bg-[#212E61] text-[#CEA663] font-bold flex items-center justify-center">
                  {(cg.fullName || cg.name || "C").charAt(0).toUpperCase()}
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-bold text-[#212E61] truncate">{cg.fullName || cg.name || "Caregiver"}</p>
                  <p className="text-xs text-[#667085] truncate">{cg.rank || "Verified VACS Caregiver"}</p>
                </div>
              </div>
              <div className="pt-2 border-t border-[#E6EAF0] flex items-center justify-between text-xs text-[#475569]">
                <span className="inline-flex items-center gap-1 text-[#065F46] font-semibold">
                  <CheckCircle2 size={13} />
                  <span>Background Checked</span>
                </span>
                {cg.phone && <span>{cg.phone}</span>}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function ClientCarePlanView({
  beneficiary,
  isRecipient,
}: {
  beneficiary: any;
  isRecipient?: boolean;
}) {
  const tasks: string[] = Array.isArray(beneficiary?.routineTasks)
    ? beneficiary.routineTasks
    : [];
  return (
    <div className="space-y-6 font-sans">
      <div>
        <h2 className="text-2xl font-bold text-[#212E61] tracking-tight">
          {isRecipient ? "My Care Plan" : "Care Plan"}
        </h2>
        <p className="text-sm text-[#667085] mt-1">
          Approved daily support routine and service details.
        </p>
      </div>
      <div className="bg-white border border-[#E6EAF0] rounded-2xl p-6 space-y-5">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="p-4 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0]">
            <p className="text-xs text-[#667085] font-semibold">Service Tier</p>
            <p className="text-base font-bold text-[#212E61] mt-1">
              {String(beneficiary?.serviceTier || beneficiary?.tier || "Standard").replace(/_/g, " ")}
            </p>
          </div>
          <div className="p-4 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0]">
            <p className="text-xs text-[#667085] font-semibold">Care Status</p>
            <p className="text-base font-bold text-[#065F46] mt-1">
              {String(beneficiary?.status || "ACTIVE").replace(/_/g, " ")}
            </p>
          </div>
          <div className="p-4 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0]">
            <p className="text-xs text-[#667085] font-semibold">Home Branch</p>
            <p className="text-base font-bold text-[#212E61] mt-1 capitalize">
              {beneficiary?.branchId || "Owerri"}
            </p>
          </div>
        </div>

        <div className="space-y-2.5">
          <h3 className="text-sm font-bold text-[#212E61] flex items-center gap-2">
            <ClipboardList size={16} className="text-[#CEA663]" />
            <span>Daily Support Routine</span>
          </h3>
          {tasks.length === 0 ? (
            <p className="text-sm text-[#667085] bg-[#F7F8FA] p-4 rounded-xl border border-[#E6EAF0]">
              {beneficiary?.careNeedsSummary ||
                beneficiary?.carePlanNotes ||
                "Your supervising nurse will publish daily home care tasks here after onboarding."}
            </p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {tasks.map((task, idx) => (
                <div
                  key={idx}
                  className="p-3.5 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] text-sm text-[#263044] flex items-center gap-2"
                >
                  <CheckCircle2 size={15} className="text-[#065F46] shrink-0" />
                  <span>{task}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export function ClientDocumentsView({ documents }: { documents: any[] }) {
  return (
    <div className="space-y-6 font-sans">
      <div>
        <h2 className="text-2xl font-bold text-[#212E61] tracking-tight">Documents</h2>
        <p className="text-sm text-[#667085] mt-1">
          Signed service agreements, care summaries, and receipts linked to your account.
        </p>
      </div>
      <div className="bg-white border border-[#E6EAF0] rounded-2xl overflow-hidden">
        {documents.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <FileText size={30} className="text-[#A3C7CF] mx-auto" />
            <p className="text-base font-bold text-[#212E61]">No documents uploaded yet</p>
            <p className="text-sm text-[#667085]">
              Service agreements and receipts shared by VACS will appear here.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-[#E6EAF0]">
            {documents.map((d) => (
              <div key={d.id} className="px-5 py-4 flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <p className="text-sm font-bold text-[#212E61] truncate">{d.title || "Document"}</p>
                  <p className="text-xs text-[#667085]">
                    {d.category || "General"} • {d.createdAtIso ? new Date(d.createdAtIso).toLocaleDateString() : "—"}
                  </p>
                </div>
                {d.url && (
                  <a
                    href={d.url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E6EAF0] text-xs font-semibold text-[#212E61] hover:bg-[#F7F8FA]"
                  >
                    <Download size={13} />
                    <span>Open</span>
                  </a>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export function ClientSupportTicketsView({
  user,
  tickets,
  beneficiaryId,
}: {
  user: any;
  tickets: any[];
  beneficiaryId: string;
}) {
  const uid = auth.currentUser?.uid || user?.uid;
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!uid || !subject.trim() || !message.trim()) return;
    setSaving(true);
    setNotice(null);
    try {
      await addDoc(collection(db, "support_tickets"), {
        ownerUid: uid,
        ownerName: user?.fullName || user?.email || "Client",
        beneficiaryId,
        subject: subject.trim(),
        message: message.trim(),
        status: "OPEN",
        createdAtIso: new Date().toISOString(),
      });
      setSubject("");
      setMessage("");
      setNotice("Support request sent. Our team will respond shortly.");
    } catch (err: any) {
      setNotice(err?.message || "Could not send support request.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6 font-sans">
      <div>
        <h2 className="text-2xl font-bold text-[#212E61] tracking-tight">Support Requests</h2>
        <p className="text-sm text-[#667085] mt-1">
          Reach your care team for schedule changes, questions, or help.
        </p>
      </div>
      {notice && (
        <div className="p-3.5 rounded-xl bg-[#D1FAE5]/60 text-sm text-[#065F46] font-medium">
          {notice}
        </div>
      )}
      <form onSubmit={handleSubmit} className="bg-white border border-[#E6EAF0] rounded-2xl p-5 space-y-4">
        <input
          required
          value={subject}
          onChange={(e) => setSubject(e.target.value)}
          placeholder="Short subject (e.g. Change Friday morning visit)"
          className="w-full h-11 px-3.5 rounded-xl border border-[#E6EAF0] text-sm"
        />
        <textarea
          required
          rows={3}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          placeholder="Tell us how we can help..."
          className="w-full p-3.5 rounded-xl border border-[#E6EAF0] text-sm"
        />
        <Button type="submit" disabled={saving} className="bg-[#212E61] text-white">
          <Send size={14} />
          <span>{saving ? "Sending..." : "Submit Request"}</span>
        </Button>
      </form>

      <div className="bg-white border border-[#E6EAF0] rounded-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E6EAF0] flex items-center gap-2">
          <LifeBuoy size={16} className="text-[#CEA663]" />
          <h3 className="text-sm font-bold text-[#212E61]">Your Requests ({tickets.length})</h3>
        </div>
        {tickets.length === 0 ? (
          <div className="p-8 text-center text-sm text-[#667085]">No open requests right now.</div>
        ) : (
          <div className="divide-y divide-[#E6EAF0]">
            {tickets.map((t) => (
              <div key={t.id} className="px-5 py-4 flex items-start justify-between gap-4">
                <div>
                  <p className="text-sm font-bold text-[#212E61]">{t.subject}</p>
                  <p className="text-xs text-[#475569] mt-1">{t.message}</p>
                </div>
                <span
                  className={cn(
                    "px-2.5 py-1 rounded-full text-[11px] font-bold shrink-0",
                    t.status === "RESOLVED" || t.status === "CLOSED"
                      ? "bg-[#D1FAE5] text-[#065F46]"
                      : "bg-[#F7F0E4] text-[#86602B]"
                  )}
                >
                  {t.status || "OPEN"}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export function ClientAccountSettingsView({
  user,
  isRecipient,
}: {
  user: any;
  isRecipient?: boolean;
}) {
  const uid = auth.currentUser?.uid || user?.uid;
  const [fullName, setFullName] = useState(user?.fullName || user?.full_name || "");
  const [phone, setPhone] = useState(user?.phone || user?.phoneNumber || "");
  const [address, setAddress] = useState(user?.address || "");
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!uid) return;
    setSaving(true);
    setSaved(false);
    try {
      await updateDoc(doc(db, "users", uid), {
        fullName: fullName.trim(),
        phone: phone.trim(),
        address: address.trim(),
        updatedAt: new Date().toISOString(),
      });
      setSaved(true);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6 font-sans max-w-2xl">
      <div>
        <h2 className="text-2xl font-bold text-[#212E61] tracking-tight flex items-center gap-2">
          <Settings size={22} className="text-[#CEA663]" />
          <span>{isRecipient ? "My Profile" : "Account Settings"}</span>
        </h2>
        <p className="text-sm text-[#667085] mt-1">Keep your contact details up to date.</p>
      </div>
      <form onSubmit={handleSave} className="bg-white border border-[#E6EAF0] rounded-2xl p-6 space-y-4">
        <div>
          <label className="block text-xs font-bold text-[#475569] mb-1">Full Name</label>
          <input
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            className="w-full h-11 px-3.5 rounded-xl border border-[#E6EAF0] text-sm"
          />
        </div>
        <div>
          <label className="block text-xs font-bold text-[#475569] mb-1">Email</label>
          <input
            disabled
            value={user?.email || ""}
            className="w-full h-11 px-3.5 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-sm text-[#667085]"
          />
        </div>
        <div>
          <label className="block text-xs font-bold text-[#475569] mb-1">Phone Number</label>
          <input
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            className="w-full h-11 px-3.5 rounded-xl border border-[#E6EAF0] text-sm"
          />
        </div>
        <div>
          <label className="block text-xs font-bold text-[#475569] mb-1">Address</label>
          <input
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            className="w-full h-11 px-3.5 rounded-xl border border-[#E6EAF0] text-sm"
          />
        </div>
        <div className="flex items-center gap-3 pt-2">
          <Button type="submit" disabled={saving} className="bg-[#212E61] text-white">
            {saving ? "Saving..." : "Save Changes"}
          </Button>
          {saved && (
            <span className="text-xs font-semibold text-[#065F46] inline-flex items-center gap-1">
              <CheckCircle2 size={14} />
              <span>Profile updated</span>
            </span>
          )}
        </div>
      </form>
    </div>
  );
}
