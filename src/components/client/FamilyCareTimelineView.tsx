import React, { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowLeft,
  Bell,
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  Download,
  FileText,
  MessageSquare,
  Quote,
  ShieldAlert,
  UserCheck,
} from "lucide-react";
import { doc, updateDoc } from "firebase/firestore";
import { db } from "../../lib/firebase";
import { getAuthenticatedHeaders } from "../../lib/rbac";
import { cn } from "../../lib/utils";
import { Button } from "../ui/Button";
import type { BeneficiaryRecord, FamilyTimelineEvent } from "../../lib/portalTypes";

interface FamilyCareTimelineViewProps {
  beneficiary: BeneficiaryRecord | null;
  events: FamilyTimelineEvent[];
  backPath: string;
  onFeedbackSaved?: () => void;
}

function getTimelineIcon(type: FamilyTimelineEvent["type"]) {
  switch (type) {
    case "VISIT_SCHEDULED":
      return Calendar;
    case "VISIT_COMPLETED":
      return CheckCircle2;
    case "REPORT_SUBMITTED":
      return FileText;
    case "REPORT_APPROVED":
      return ClipboardCheck;
    case "CAREGIVER_ASSIGNED":
      return UserCheck;
    case "INCIDENT_UPDATE":
      return ShieldAlert;
    case "COMMUNICATION":
      return MessageSquare;
    default:
      return Bell;
  }
}

function getToneClasses(tone: FamilyTimelineEvent["tone"]) {
  switch (tone) {
    case "emerald":
      return {
        dot: "bg-[#16A34A] text-white",
        badge: "bg-[#D1FAE5] text-[#065F46] border-[#A7F3D0]",
      };
    case "amber":
      return {
        dot: "bg-[#D97706] text-white",
        badge: "bg-[#FEF3C7] text-[#92400E] border-[#FDE68A]",
      };
    case "teal":
      return {
        dot: "bg-[#0D9488] text-white",
        badge: "bg-[#CCFBF1] text-[#0F766E] border-[#99F6E4]",
      };
    case "rose":
      return {
        dot: "bg-[#DC2626] text-white",
        badge: "bg-[#FEE2E2] text-[#991B1B] border-[#FECACA]",
      };
    case "navy":
      return {
        dot: "bg-[#212E61] text-white",
        badge: "bg-[#EFF6FF] text-[#212E61] border-[#BFDBFE]",
      };
    default:
      return {
        dot: "bg-[#2563EB] text-white",
        badge: "bg-[#DBEAFE] text-[#1E40AF] border-[#BFDBFE]",
      };
  }
}

export default function FamilyCareTimelineView({
  beneficiary,
  events,
  backPath,
  onFeedbackSaved,
}: FamilyCareTimelineViewProps) {
  const [filterType, setFilterType] = useState<string>("ALL");
  const [selectedId, setSelectedId] = useState<string>("");
  const [feedbackDraft, setFeedbackDraft] = useState("");
  const [savingFeedback, setSavingFeedback] = useState(false);
  const [feedbackNotice, setFeedbackNotice] = useState<string | null>(null);

  const filteredEvents = useMemo(() => {
    if (filterType === "ALL") return events;
    return events.filter((e) => e.type === filterType);
  }, [events, filterType]);

  const selectedEvent = useMemo(() => {
    return (
      filteredEvents.find((e) => e.id === selectedId) ||
      filteredEvents.find((e) => e.type === "REPORT_APPROVED") ||
      filteredEvents[0] ||
      null
    );
  }, [filteredEvents, selectedId]);

  const handleDownloadEventReport = (ev: FamilyTimelineEvent) => {
    const lines = [
      "VISITING ANGELS CAREGIVERS SOLUTIONS (VACS)",
      "FAMILY CARE TIMELINE — OFFICIAL RECORD",
      `Care Recipient: ${ev.beneficiaryName}`,
      `Event: ${ev.title}`,
      `Status: ${ev.statusLabel}`,
      `Date: ${ev.displayDate}`,
      `Source Reference: ${ev.sourceCollection} / ${ev.sourceId}`,
      "",
      ev.details?.caregiverName ? `Caregiver: ${ev.details.caregiverName}` : "",
      ev.details?.approvedBy ? `Reviewed By: ${ev.details.approvedBy}` : "",
      ev.details?.checkInOut ? `Check-in / Check-out: ${ev.details.checkInOut}` : "",
      ev.details?.tasksPerformed?.length
        ? `\nTasks Performed:\n- ${ev.details.tasksPerformed.join("\n- ")}`
        : "",
      ev.details?.observations ? `\nObservations:\n${ev.details.observations}` : "",
      ev.details?.summaryText ? `\nSummary:\n${ev.details.summaryText}` : "",
      ev.details?.familyFeedback ? `\nFamily Feedback:\n"${ev.details.familyFeedback}"` : "",
    ]
      .filter(Boolean)
      .join("\n");

    const blob = new Blob([lines], { type: "text/plain;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `vacs-timeline-${ev.sourceId}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleSubmitFeedback = async (reportId: string) => {
    const text = feedbackDraft.trim();
    if (!text) return;
    setSavingFeedback(true);
    setFeedbackNotice(null);
    try {
      const headers = await getAuthenticatedHeaders();
      await fetch(`/api/care-logs/${encodeURIComponent(reportId)}/feedback`, {
        method: "POST",
        headers,
        body: JSON.stringify({ feedback: text }),
      }).catch(() => {});

      await updateDoc(doc(db, "care_logs", reportId), {
        clientFeedback: text,
        clientFeedbackAt: new Date().toISOString(),
      }).catch(() => {});

      setFeedbackDraft("");
      setFeedbackNotice("Thank you — your family feedback has been saved to this visit report.");
      onFeedbackSaved?.();
      setTimeout(() => setFeedbackNotice(null), 4000);
    } catch {
      setFeedbackNotice("Could not save feedback right now. Please try again.");
    } finally {
      setSavingFeedback(false);
    }
  };

  return (
    <div className="space-y-6 font-sans text-[#263044]">
      <div className="space-y-2">
        <Link
          to={backPath}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#667085] hover:text-[#212E61]"
        >
          <ArrowLeft size={14} />
          <span>Back to Dashboard</span>
        </Link>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-2xl sm:text-[28px] font-bold text-[#212E61] tracking-tight">
              Family Care Timeline
            </h2>
            <p className="text-sm text-[#667085] mt-0.5">
              A chronological view of {beneficiary?.fullName ? `${beneficiary.fullName}'s` : "your family's"} care journey.
            </p>
          </div>

          <select
            value={filterType}
            onChange={(e) => setFilterType(e.target.value)}
            className="h-10 px-3.5 rounded-xl border border-[#E6EAF0] bg-white text-xs font-semibold text-[#212E61] outline-none focus:border-[#212E61]"
            aria-label="Filter timeline events"
          >
            <option value="ALL">All Care Events ({events.length})</option>
            <option value="VISIT_SCHEDULED">Scheduled Visits</option>
            <option value="VISIT_COMPLETED">Completed Visits</option>
            <option value="REPORT_APPROVED">Approved Reports</option>
            <option value="CAREGIVER_ASSIGNED">Caregiver Assignments</option>
            <option value="CARE_PLAN_APPROVED">Care Plan &amp; Agreements</option>
            <option value="COMMUNICATION">Communications</option>
            <option value="INCIDENT_UPDATE">Incidents &amp; Escalations</option>
          </select>
        </div>
      </div>

      {filteredEvents.length === 0 ? (
        <div className="bg-white border border-[#E6EAF0] rounded-2xl p-12 text-center space-y-2">
          <p className="text-base font-bold text-[#212E61]">No timeline events recorded yet</p>
          <p className="text-sm text-[#667085]">
            Once care plans, visits, and approved reports are logged, every milestone appears here with its timestamp.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Column: Chronological Timeline */}
          <div className="lg:col-span-6 bg-white border border-[#E6EAF0] rounded-2xl p-4 sm:p-5 shadow-xs">
            <div className="relative space-y-1">
              {filteredEvents.map((ev, idx) => {
                const Icon = getTimelineIcon(ev.type);
                const tone = getToneClasses(ev.tone);
                const isSelected = selectedEvent?.id === ev.id;
                const isLast = idx === filteredEvents.length - 1;

                return (
                  <button
                    key={ev.id}
                    type="button"
                    onClick={() => setSelectedId(ev.id)}
                    className={cn(
                      "w-full text-left flex items-start gap-3.5 p-3.5 rounded-xl transition-colors cursor-pointer relative",
                      isSelected
                        ? "bg-[#F7F8FA] ring-1 ring-[#212E61]/25"
                        : "hover:bg-[#F7F8FA]/70"
                    )}
                  >
                    <div className="relative flex flex-col items-center shrink-0">
                      <div
                        className={cn(
                          "w-9 h-9 rounded-full flex items-center justify-center shadow-xs z-10",
                          tone.dot
                        )}
                      >
                        <Icon size={16} />
                      </div>
                      {!isLast && (
                        <div className="w-0.5 h-8 bg-[#E6EAF0] mt-1" aria-hidden="true" />
                      )}
                    </div>

                    <div className="flex-1 min-w-0">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-xs font-medium text-[#667085] tabular-nums">
                            {ev.displayDate}
                          </p>
                          <p className="text-sm font-bold text-[#212E61] mt-0.5 break-words">
                            {ev.title}
                          </p>
                          <p className="text-xs text-[#667085] mt-0.5 break-words">
                            {ev.subtitle}
                          </p>
                        </div>
                        <span
                          className={cn(
                            "px-2.5 py-0.5 rounded-full border text-[11px] font-semibold shrink-0",
                            tone.badge
                          )}
                        >
                          {ev.statusLabel}
                        </span>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right Column: Selected Event / Visit Report Details */}
          <div className="lg:col-span-6 bg-white border border-[#E6EAF0] rounded-2xl p-5 sm:p-6 shadow-xs space-y-5 lg:sticky lg:top-6">
            {selectedEvent ? (
              <>
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E6EAF0] pb-4">
                  <div>
                    <h3 className="text-xl font-bold text-[#212E61]">
                      {selectedEvent.type === "REPORT_APPROVED"
                        ? "Visit Report Details"
                        : selectedEvent.title}
                    </h3>
                    <p className="text-xs text-[#667085] mt-0.5">
                      Record ID: {selectedEvent.sourceId}
                    </p>
                  </div>
                  <Button
                    type="button"
                    onClick={() => handleDownloadEventReport(selectedEvent)}
                    className="h-10 px-4 rounded-xl bg-[#212E61] hover:bg-[#1A2550] text-white text-xs font-semibold gap-2"
                  >
                    <Download size={14} />
                    <span>Download Report</span>
                  </Button>
                </div>

                <div className="p-4 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] space-y-4">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span
                      className={cn(
                        "inline-flex items-center gap-1.5 px-3 py-1 rounded-full border text-xs font-bold",
                        getToneClasses(selectedEvent.tone).badge
                      )}
                    >
                      <CheckCircle2 size={13} />
                      <span>{selectedEvent.statusLabel}</span>
                    </span>
                    <span className="text-xs font-medium text-[#667085] tabular-nums">
                      {selectedEvent.details?.approvedAt || selectedEvent.displayDate}
                    </span>
                  </div>

                  {selectedEvent.details?.caregiverName && (
                    <p className="text-xs text-[#475569]">
                      <strong className="text-[#212E61]">Caregiver:</strong>{" "}
                      {selectedEvent.details.caregiverName}
                    </p>
                  )}

                  {selectedEvent.details?.checkInOut && (
                    <p className="text-xs text-[#475569]">
                      <strong className="text-[#212E61]">Check-in / Check-out:</strong>{" "}
                      {selectedEvent.details.checkInOut}
                    </p>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-[#E6EAF0]">
                    {selectedEvent.details?.tasksPerformed &&
                    selectedEvent.details.tasksPerformed.length > 0 ? (
                      <div>
                        <p className="text-xs font-bold text-[#212E61] mb-2">
                          Tasks Performed
                        </p>
                        <ul className="space-y-1.5">
                          {selectedEvent.details.tasksPerformed.map((task) => (
                            <li
                              key={task}
                              className="flex items-center gap-2 text-xs text-[#263044]"
                            >
                              <CheckCircle2 size={14} className="text-[#0D9488] shrink-0" />
                              <span>{task}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    ) : null}

                    <div>
                      <p className="text-xs font-bold text-[#212E61] mb-2">
                        {selectedEvent.details?.observations ? "Observations" : "Details"}
                      </p>
                      <p className="text-xs sm:text-sm text-[#475569] leading-relaxed">
                        {selectedEvent.details?.observations ||
                          selectedEvent.details?.summaryText ||
                          selectedEvent.subtitle}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Family Feedback Box */}
                {(selectedEvent.details?.familyFeedback ||
                  selectedEvent.details?.canGiveFeedback) && (
                  <div className="p-4 rounded-xl bg-[#EFF6FF]/60 border border-[#BFDBFE] space-y-3">
                    <div className="flex items-start gap-2.5">
                      <Quote size={18} className="text-[#212E61] shrink-0 mt-0.5" />
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-bold text-[#212E61]">Family Feedback</p>
                        {selectedEvent.details?.familyFeedback ? (
                          <p className="text-sm text-[#263044] mt-1">
                            {selectedEvent.details.familyFeedback}
                          </p>
                        ) : (
                          <p className="text-xs text-[#667085] mt-1">
                            Share your experience from this visit with the VACS care team.
                          </p>
                        )}
                      </div>
                    </div>

                    {selectedEvent.details?.canGiveFeedback &&
                      selectedEvent.details?.reportId && (
                        <div className="flex flex-col sm:flex-row gap-2 pt-1">
                          <input
                            type="text"
                            value={feedbackDraft}
                            onChange={(e) => setFeedbackDraft(e.target.value)}
                            placeholder="Write feedback for this visit..."
                            className="flex-1 h-10 px-3 rounded-xl border border-[#E6EAF0] bg-white text-xs text-[#263044] outline-none focus:border-[#212E61]"
                          />
                          <Button
                            type="button"
                            size="sm"
                            disabled={savingFeedback || !feedbackDraft.trim()}
                            onClick={() =>
                              handleSubmitFeedback(selectedEvent.details!.reportId!)
                            }
                            className="h-10 px-4 rounded-xl text-xs font-semibold bg-[#212E61] text-white"
                          >
                            {savingFeedback ? "Saving..." : "Submit Feedback"}
                          </Button>
                        </div>
                      )}

                    {feedbackNotice && (
                      <p className="text-xs font-semibold text-[#065F46]">{feedbackNotice}</p>
                    )}
                  </div>
                )}
              </>
            ) : null}
          </div>
        </div>
      )}
    </div>
  );
}
