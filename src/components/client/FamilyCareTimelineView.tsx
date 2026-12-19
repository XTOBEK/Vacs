import { useState, type FormEvent } from "react";
import {
  CheckCircle2,
  Download,
  Calendar,
  Clock,
  UserCheck,
  MessageSquare,
  FileText,
  Send,
} from "lucide-react";
import { addDoc, collection } from "firebase/firestore";
import { auth, db } from "../../lib/firebase";
import { Button } from "../ui/Button";
import { cn } from "../../lib/utils";

/**
 * Matches the VACS Family Care Timeline reference layout:
 * Left chronological rail of RN-approved visits + Right Visit Report Details card.
 * Displays ONLY approved, client-visible service reports (no internal RN/HR notes).
 */
export function FamilyCareTimelineView({
  logs,
  beneficiaryName,
  user,
}: {
  logs: any[];
  beneficiaryName: string;
  user: any;
}) {
  const approvedLogs = logs.filter(
    (l) =>
      l.clientVisible !== false &&
      (!l.reportStatus || l.reportStatus === "RN_APPROVED")
  );
  const [selectedId, setSelectedId] = useState<string>(approvedLogs[0]?.id || "");
  const [feedback, setFeedback] = useState("");
  const [sending, setSending] = useState(false);
  const [feedbackNotice, setFeedbackNotice] = useState<string | null>(null);

  const selected =
    approvedLogs.find((l) => l.id === selectedId) || approvedLogs[0] || null;

  const handleDownloadReport = (log: any) => {
    const lines = [
      `VACS Approved Visit Report`,
      `Beneficiary: ${log.clientName || beneficiaryName || "Client"}`,
      `Caregiver: ${log.caregiverName || "Assigned Caregiver"}`,
      `Date & Time: ${log.watTimestamp || log.timestamp || "—"}`,
      `Status: RN Approved`,
      ``,
      `Activities Completed:`,
      ...(Array.isArray(log.activities) && log.activities.length > 0
        ? log.activities.map((a: string) => `- ${a}`)
        : ["- Routine daily home support"]),
      ``,
      `Caregiver Observations:`,
      String(log.familySummary || log.notes || "No observations recorded."),
    ];
    const blob = new Blob([lines.join("\n")], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `VACS-Visit-Report-${(log.id || "visit").slice(0, 20)}.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleSendFeedback = async (e: FormEvent) => {
    e.preventDefault();
    if (!selected || !feedback.trim()) return;
    setSending(true);
    setFeedbackNotice(null);
    try {
      await addDoc(collection(db, "support_tickets"), {
        ownerUid: auth.currentUser?.uid || user?.uid || "family",
        ownerName: user?.fullName || user?.email || "Family Member",
        beneficiaryId: selected.clientId || "",
        relatedLogId: selected.id,
        subject: `Feedback on visit report (${selected.watTimestamp || selected.id})`,
        message: feedback.trim(),
        status: "OPEN",
        createdAtIso: new Date().toISOString(),
      });
      setFeedback("");
      setFeedbackNotice("Thank you — your feedback has been sent to your care coordinator.");
    } catch (err: any) {
      setFeedbackNotice(err?.message || "Could not send feedback right now.");
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="space-y-6 font-sans">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold text-[#212E61] tracking-tight">
            Family Care Timeline
          </h2>
          <p className="text-sm text-[#667085] mt-1">
            Approved home visit summaries for{" "}
            <span className="font-semibold text-[#212E61]">{beneficiaryName || "your loved one"}</span>.
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#D1FAE5] text-[#065F46] text-xs font-bold self-start sm:self-auto">
          <CheckCircle2 size={14} />
          <span>{approvedLogs.length} Approved Reports</span>
        </span>
      </div>

      {approvedLogs.length === 0 ? (
        <div className="bg-white border border-[#E6EAF0] rounded-2xl p-10 text-center space-y-2">
          <FileText size={32} className="text-[#A3C7CF] mx-auto" />
          <p className="text-base font-bold text-[#212E61]">No approved visit reports yet</p>
          <p className="text-sm text-[#667085] max-w-md mx-auto">
            After each home visit is reviewed and approved by our supervising nurse, it appears here.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Left chronological rail */}
          <div className="lg:col-span-5 bg-white border border-[#E6EAF0] rounded-2xl p-4 space-y-2 max-h-[680px] overflow-y-auto">
            {approvedLogs.map((log) => {
              const isSelected = selected?.id === log.id;
              return (
                <button
                  key={log.id}
                  type="button"
                  onClick={() => setSelectedId(log.id)}
                  className={cn(
                    "w-full text-left p-4 rounded-xl border transition-all flex gap-3",
                    isSelected
                      ? "bg-[#212E61] text-white border-[#212E61] shadow-sm"
                      : "bg-[#F7F8FA] hover:bg-white border-[#E6EAF0] text-[#212E61]"
                  )}
                >
                  <div className="flex flex-col items-center pt-1">
                    <span
                      className={cn(
                        "w-2.5 h-2.5 rounded-full",
                        isSelected ? "bg-[#CEA663]" : "bg-[#A3C7CF]"
                      )}
                    />
                    <span
                      className={cn(
                        "w-px flex-1 mt-1.5",
                        isSelected ? "bg-white/25" : "bg-[#E6EAF0]"
                      )}
                    />
                  </div>
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold truncate">
                        {log.watTimestamp || log.timestamp || "Verified Visit"}
                      </span>
                      <span
                        className={cn(
                          "px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0",
                          isSelected
                            ? "bg-[#CEA663] text-[#212E61]"
                            : "bg-[#D1FAE5] text-[#065F46]"
                        )}
                      >
                        Approved
                      </span>
                    </div>
                    <p
                      className={cn(
                        "text-sm font-semibold truncate",
                        isSelected ? "text-white" : "text-[#263044]"
                      )}
                    >
                      {log.caregiverName || "VACS Caregiver"}
                    </p>
                    <p
                      className={cn(
                        "text-xs line-clamp-2",
                        isSelected ? "text-white/75" : "text-[#667085]"
                      )}
                    >
                      {log.familySummary || log.notes || "Home care routine completed."}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Right Visit Report Details card */}
          {selected && (
            <div className="lg:col-span-7 bg-white border border-[#E6EAF0] rounded-2xl p-6 space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 border-b border-[#E6EAF0] pb-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="px-2.5 py-1 rounded-full bg-[#D1FAE5] text-[#065F46] text-[11px] font-bold inline-flex items-center gap-1">
                      <CheckCircle2 size={12} />
                      <span>Nurse Approved</span>
                    </span>
                    <span className="text-xs text-[#667085]">Ref: {selected.id?.slice(0, 12)}</span>
                  </div>
                  <h3 className="text-xl font-bold text-[#212E61]">Visit Report Details</h3>
                  <div className="flex flex-wrap items-center gap-4 text-xs text-[#475569] pt-1">
                    <span className="inline-flex items-center gap-1.5">
                      <Calendar size={13} className="text-[#86602B]" />
                      {selected.watTimestamp || selected.timestamp || "—"}
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <UserCheck size={13} className="text-[#212E61]" />
                      {selected.caregiverName || "Assigned Caregiver"}
                    </span>
                    {selected.mood && (
                      <span className="inline-flex items-center gap-1.5">
                        <Clock size={13} className="text-[#A3C7CF]" />
                        Mood: {selected.mood}
                      </span>
                    )}
                  </div>
                </div>
                <Button
                  variant="outline"
                  onClick={() => handleDownloadReport(selected)}
                  className="border-[#212E61]/20 text-[#212E61] shrink-0"
                >
                  <Download size={15} />
                  <span>Download Report</span>
                </Button>
              </div>

              <div className="space-y-2.5">
                <h4 className="text-xs font-bold uppercase tracking-wider text-[#86602B]">
                  Tasks Performed
                </h4>
                {Array.isArray(selected.activities) && selected.activities.length > 0 ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {selected.activities.map((task: string, idx: number) => (
                      <div
                        key={idx}
                        className="flex items-center gap-2 px-3 py-2 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] text-sm text-[#263044]"
                      >
                        <CheckCircle2 size={15} className="text-[#065F46] shrink-0" />
                        <span>{task}</span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-sm text-[#667085] bg-[#F7F8FA] p-3.5 rounded-xl border border-[#E6EAF0]">
                    Standard daily companionship and home care checklist completed.
                  </p>
                )}
              </div>

              <div className="space-y-2">
                <h4 className="text-xs font-bold uppercase tracking-wider text-[#86602B]">
                  Care Observations
                </h4>
                <div className="p-4 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] text-sm text-[#263044] leading-relaxed">
                  {selected.familySummary || selected.notes || "No extra observations were added for this visit."}
                </div>
              </div>

              <form onSubmit={handleSendFeedback} className="pt-4 border-t border-[#E6EAF0] space-y-3">
                <h4 className="text-xs font-bold uppercase tracking-wider text-[#212E61] flex items-center gap-1.5">
                  <MessageSquare size={14} className="text-[#CEA663]" />
                  <span>Family Feedback</span>
                </h4>
                {feedbackNotice && (
                  <p className="text-xs font-medium text-[#065F46] bg-[#D1FAE5]/60 px-3 py-2 rounded-lg">
                    {feedbackNotice}
                  </p>
                )}
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    value={feedback}
                    onChange={(e) => setFeedback(e.target.value)}
                    placeholder="Share a note or question about this visit..."
                    className="flex-1 h-11 px-3.5 rounded-xl border border-[#E6EAF0] text-sm focus:outline-none focus:border-[#212E61]"
                  />
                  <Button type="submit" disabled={sending || !feedback.trim()} className="bg-[#212E61] text-white h-11">
                    <Send size={14} />
                    <span>{sending ? "Sending..." : "Send Feedback"}</span>
                  </Button>
                </div>
              </form>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
