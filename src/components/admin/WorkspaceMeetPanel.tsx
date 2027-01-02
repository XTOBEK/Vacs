import React, { useCallback, useEffect, useState } from "react";
import {
  Calendar,
  Check,
  Copy,
  ExternalLink,
  Plus,
  RefreshCw,
  Trash2,
  Video,
} from "lucide-react";
import { Button } from "../ui/Button";
import {
  type CalendarMeetEvent,
  type MeetSpaceResult,
  createMeetSpace,
  deleteCalendarEvent,
  isSafeGoogleUrl,
  listUpcomingCalendarEvents,
  scheduleMeetEvent,
} from "../../lib/googleWorkspace";

export interface ConfirmActionSpec {
  title: string;
  description: string;
  confirmLabel: string;
  onConfirm: () => Promise<void>;
}

export interface MeetPrefillSpec {
  title?: string;
  guestEmail?: string;
  notes?: string;
}

export default function WorkspaceMeetPanel({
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
  prefill?: MeetPrefillSpec;
}) {
  const [events, setEvents] = useState<CalendarMeetEvent[]>([]);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [instantMeet, setInstantMeet] = useState<MeetSpaceResult | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Schedule form state
  const [summary, setSummary] = useState(prefill?.title || "");
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [startTime, setStartTime] = useState("10:00");
  const [durationMins, setDurationMins] = useState("30");
  const [guestEmails, setGuestEmails] = useState(prefill?.guestEmail || "");
  const [notes, setNotes] = useState(prefill?.notes || "");

  useEffect(() => {
    if (!prefill) return;
    if (prefill.title) setSummary(prefill.title);
    if (prefill.guestEmail) setGuestEmails(prefill.guestEmail);
    if (prefill.notes) setNotes(prefill.notes);
  }, [prefill?.title, prefill?.guestEmail, prefill?.notes]);

  const loadEvents = useCallback(async () => {
    setLoading(true);
    try {
      const list = await listUpcomingCalendarEvents(accessToken);
      setEvents(list);
    } catch (err) {
      onError(err, "Could not load upcoming meetings.");
    } finally {
      setLoading(false);
    }
  }, [accessToken, onError]);

  useEffect(() => {
    loadEvents();
  }, [loadEvents]);

  const handleCopy = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => {
        setCopiedKey((prev) => (prev === key ? null : prev));
      }, 2000);
    } catch {
      setCopiedKey(null);
    }
  };

  const handleInstantMeet = () => {
    onRequestConfirm({
      title: "Create Instant Google Meet",
      description: "Create a new Google Meet video room link right now?",
      confirmLabel: "Create Link",
      onConfirm: async () => {
        setBusy(true);
        try {
          const space = await createMeetSpace(accessToken);
          setInstantMeet(space);
          onFeedback({
            type: "ok",
            text: "Instant Google Meet link created. Copy or share it below.",
          });
        } catch (err) {
          onError(err, "Could not create a Google Meet link.");
        } finally {
          setBusy(false);
        }
      },
    });
  };

  const handleScheduleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!summary.trim() || !date || !startTime) {
      onFeedback({ type: "err", text: "Please enter a title, date, and start time." });
      return;
    }

    const startDate = new Date(`${date}T${startTime}:00+01:00`);
    if (Number.isNaN(startDate.getTime())) {
      onFeedback({ type: "err", text: "Please pick a valid date and time." });
      return;
    }
    const endDate = new Date(startDate.getTime() + Number(durationMins || 30) * 60000);
    const attendees = guestEmails
      .split(",")
      .map((s) => s.trim())
      .filter((s) => s.includes("@"));

    onRequestConfirm({
      title: "Schedule Google Meet Call",
      description: `Add "${summary.trim()}" to your Google Calendar with a Google Meet link${
        attendees.length > 0 ? ` and invite ${attendees.join(", ")}` : ""
      }?`,
      confirmLabel: "Schedule Call",
      onConfirm: async () => {
        setBusy(true);
        try {
          const created = await scheduleMeetEvent(accessToken, {
            summary: summary.trim(),
            description: notes.trim(),
            startDateTimeIso: startDate.toISOString(),
            endDateTimeIso: endDate.toISOString(),
            attendeeEmails: attendees,
          });
          setSummary("");
          setGuestEmails("");
          setNotes("");
          setEvents((prev) =>
            [created, ...prev.filter((ev) => ev.id !== created.id)].sort((a, b) =>
              a.startIso.localeCompare(b.startIso)
            )
          );
          onFeedback({
            type: "ok",
            text: `Scheduled "${created.summary}" with a Google Meet link.`,
          });
        } catch (err) {
          onError(err, "Could not schedule the meeting.");
        } finally {
          setBusy(false);
        }
      },
    });
  };

  const confirmDeleteEvent = (ev: CalendarMeetEvent) => {
    onRequestConfirm({
      title: "Cancel Scheduled Meeting",
      description: `Remove "${ev.summary}" from your Google Calendar?`,
      confirmLabel: "Cancel Meeting",
      onConfirm: async () => {
        setBusy(true);
        try {
          await deleteCalendarEvent(accessToken, ev.id);
          setEvents((prev) => prev.filter((item) => item.id !== ev.id));
          onFeedback({ type: "ok", text: `Removed "${ev.summary}" from your calendar.` });
        } catch (err) {
          onError(err, "Could not cancel this meeting.");
        } finally {
          setBusy(false);
        }
      },
    });
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* Left column: Instant Meet + Schedule Form */}
      <div className="lg:col-span-5 space-y-5">
        <div className="bg-white border border-[#E6EAF0] rounded-2xl p-5 space-y-3">
          <h3 className="text-base font-bold text-[#212E61] flex items-center gap-2">
            <Video size={18} />
            Instant Google Meet Link
          </h3>
          <p className="text-xs text-[#667085]">
            Need a quick video call with a family, creator, or student right now? Create a room in one click.
          </p>
          <Button
            type="button"
            disabled={busy}
            onClick={handleInstantMeet}
            className="w-full h-11 rounded-xl bg-[#212E61] hover:bg-[#1A2550] text-white text-xs font-semibold gap-2"
          >
            <Video size={15} />
            Create Instant Meet Link
          </Button>
          {instantMeet && (
            <div className="rounded-xl bg-[#EEF6F6] border border-[#CFE0E5] p-3.5 space-y-2">
              <p className="text-xs font-bold text-[#212E61]">
                Room Ready {instantMeet.meetingCode ? `· ${instantMeet.meetingCode}` : ""}
              </p>
              <p className="text-xs font-mono text-[#475569] break-all">
                {instantMeet.meetingUri}
              </p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => handleCopy("instant", instantMeet.meetingUri)}
                  className="inline-flex items-center gap-1 px-3 h-8 rounded-lg bg-[#212E61] text-white text-xs font-semibold cursor-pointer"
                >
                  {copiedKey === "instant" ? <Check size={12} /> : <Copy size={12} />}
                  <span>{copiedKey === "instant" ? "Copied" : "Copy Link"}</span>
                </button>
                {isSafeGoogleUrl(instantMeet.meetingUri) && (
                  <a
                    href={instantMeet.meetingUri}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 px-3 h-8 rounded-lg border border-[#212E61]/30 bg-white text-[#212E61] text-xs font-semibold"
                  >
                    <ExternalLink size={12} />
                    <span>Join Now</span>
                  </a>
                )}
              </div>
            </div>
          )}
        </div>

        <form
          onSubmit={handleScheduleSubmit}
          className="bg-white border border-[#E6EAF0] rounded-2xl p-5 space-y-3.5"
        >
          <h3 className="text-base font-bold text-[#212E61] flex items-center gap-2">
            <Plus size={18} />
            Schedule a Meet Call
          </h3>
          <div>
            <label className="block text-xs font-semibold text-[#667085] mb-1">
              Meeting Title *
            </label>
            <input
              type="text"
              required
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              placeholder="e.g., Family Care Plan Call"
              className="w-full h-10 px-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-sm"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div>
              <label className="block text-xs font-semibold text-[#667085] mb-1">Date *</label>
              <input
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full h-10 px-2.5 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#667085] mb-1">Time (WAT) *</label>
              <input
                type="time"
                required
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                className="w-full h-10 px-2.5 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#667085] mb-1">Length</label>
              <select
                value={durationMins}
                onChange={(e) => setDurationMins(e.target.value)}
                className="w-full h-10 px-2 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-xs"
              >
                <option value="15">15 min</option>
                <option value="30">30 min</option>
                <option value="45">45 min</option>
                <option value="60">60 min</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#667085] mb-1">
              Guest Emails (comma-separated, optional)
            </label>
            <input
              type="text"
              value={guestEmails}
              onChange={(e) => setGuestEmails(e.target.value)}
              placeholder="family@example.com, partner@example.com"
              className="w-full h-10 px-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-xs"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#667085] mb-1">
              Call Notes (Optional)
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="What you plan to discuss..."
              className="w-full p-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-xs"
            />
          </div>
          <Button
            type="submit"
            disabled={busy}
            className="w-full h-11 rounded-xl bg-[#212E61] hover:bg-[#1A2550] text-white text-xs font-semibold gap-2"
          >
            <Calendar size={15} />
            Schedule with Google Meet
          </Button>
        </form>
      </div>

      {/* Right column: Upcoming Scheduled Meetings */}
      <div className="lg:col-span-7">
        <div className="bg-white border border-[#E6EAF0] rounded-2xl p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E6EAF0] pb-4">
            <div>
              <h3 className="text-lg font-bold text-[#212E61]">Upcoming Calls</h3>
              <p className="text-xs text-[#667085]">
                Live schedule from your Google Calendar
              </p>
            </div>
            <Button
              type="button"
              variant="outline"
              disabled={loading}
              onClick={loadEvents}
              className="h-9 px-3 rounded-lg text-xs font-semibold gap-1.5"
            >
              <RefreshCw size={13} className={loading ? "animate-spin" : ""} />
              Refresh
            </Button>
          </div>

          {loading ? (
            <div className="p-8 text-center text-sm text-[#667085]">
              Loading your upcoming meetings...
            </div>
          ) : events.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#CBD5E1] bg-[#F8FAFC] p-10 text-center space-y-1.5">
              <Calendar size={26} className="mx-auto text-[#212E61]" />
              <p className="text-sm font-semibold text-[#212E61]">No upcoming meetings yet</p>
              <p className="text-xs text-[#667085]">
                Schedule a Google Meet call on the left to see it here.
              </p>
            </div>
          ) : (
            <div className="space-y-3 max-h-[560px] overflow-y-auto pr-1">
              {events.map((ev) => (
                <div
                  key={ev.id}
                  className="rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] p-4 space-y-2.5"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h4 className="text-sm font-bold text-[#212E61]">{ev.summary}</h4>
                      <p className="text-xs text-[#475569] mt-0.5">
                        {ev.startIso ? new Date(ev.startIso).toLocaleString() : "Scheduled"}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => confirmDeleteEvent(ev)}
                      className="p-1.5 rounded-lg text-[#667085] hover:text-[#991B1B] hover:bg-white cursor-pointer"
                      title="Cancel meeting"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                  {ev.attendees.length > 0 && (
                    <p className="text-[11px] text-[#667085] break-all">
                      Guests: {ev.attendees.join(", ")}
                    </p>
                  )}
                  {ev.description && (
                    <p className="text-xs text-[#475569]">{ev.description}</p>
                  )}
                  <div className="flex flex-wrap gap-2">
                    {isSafeGoogleUrl(ev.meetingUri) && (
                      <a
                        href={ev.meetingUri}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 px-3 h-8 rounded-lg bg-[#212E61] text-white text-xs font-semibold"
                      >
                        <Video size={12} />
                        <span>Join Meet</span>
                      </a>
                    )}
                    {ev.meetingUri && (
                      <button
                        type="button"
                        onClick={() => handleCopy(ev.id, ev.meetingUri)}
                        className="inline-flex items-center gap-1 px-3 h-8 rounded-lg border border-[#E6EAF0] bg-white text-[#212E61] text-xs font-semibold cursor-pointer"
                      >
                        {copiedKey === ev.id ? <Check size={12} /> : <Copy size={12} />}
                        <span>{copiedKey === ev.id ? "Copied" : "Copy Link"}</span>
                      </button>
                    )}
                    {isSafeGoogleUrl(ev.htmlLink) && (
                      <a
                        href={ev.htmlLink}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 px-3 h-8 rounded-lg border border-[#E6EAF0] bg-white text-[#212E61] text-xs font-semibold"
                      >
                        <ExternalLink size={12} />
                        <span>Open in Calendar</span>
                      </a>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
