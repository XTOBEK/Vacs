import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  Eye,
  FileText,
  RefreshCw,
  ShieldCheck,
  Subtitles,
  Upload,
  Video,
  X,
} from "lucide-react";
import { auth } from "../../../lib/firebase";
import {
  type AcademyVideoStatus,
  formatLevelLessonLabel,
} from "../../../lib/academyVideoManifest";
import {
  TIERED_ACADEMY_COURSES,
  type TieredAcademyCourse,
} from "../../../lib/academyTieredCurriculum";
import LessonVideoPlayer from "./LessonVideoPlayer";
import { cn } from "../../../lib/utils";

interface CatalogVideoItem {
  courseId: string;
  level: 1 | 2 | 3 | 4;
  lessonNumber: number;
  globalOrder: number;
  displayLabel: string;
  title: string;
  videoFile: string;
  captionsFile: string;
  videoStoragePath: string;
  captionsStoragePath: string;
  durationMins: number;
  videoStatus: AcademyVideoStatus;
  storageDestination: string | null;
  hasCaptions: boolean;
  fileSizeBytes: number;
  captionsSizeBytes: number;
  transcript: string;
  uploadedBy: string | null;
  uploadedAtIso: string | null;
  approvedBy: string | null;
  approvedAtIso: string | null;
}

interface AnalyticsLessonRow {
  courseId: string;
  displayLabel: string;
  title: string;
  level: number;
  lessonNumber: number;
  videoStatus: AcademyVideoStatus;
  starts: number;
  completions: number;
  completionRatePct: number;
  avgDropOffPct: number | null;
  avgDropOffSec: number | null;
  quizPassedAfterVideo: number;
}

interface AnalyticsPayload {
  summary: {
    totalLessons: number;
    missingCount: number;
    uploadedCount: number;
    approvedCount: number;
    totalStarts: number;
    totalCompletions: number;
    totalQuizPassesAfterVideo: number;
  };
  lessons: AnalyticsLessonRow[];
  missingReport: {
    courseId: string;
    displayLabel: string;
    title: string;
    expectedStoragePath: string;
    expectedCaptionsPath: string;
  }[];
  auditLogs: {
    id: string;
    actor_email: string;
    actor_role: string;
    course_id: string;
    level: number;
    lesson_number: number;
    access_result: string;
    reason: string;
    issued_at_iso: string;
  }[];
}

function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return "—";
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export default function HmLessonVideosView({ user }: { user?: any }) {
  const [activeTab, setActiveTab] = useState<"videos" | "missing" | "analytics">("videos");
  const [levelFilter, setLevelFilter] = useState<string>("ALL");
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [videos, setVideos] = useState<CatalogVideoItem[]>([]);
  const [analytics, setAnalytics] = useState<AnalyticsPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [banner, setBanner] = useState<{ tone: "ok" | "warn" | "err"; text: string } | null>(null);
  const [previewCourse, setPreviewCourse] = useState<CatalogVideoItem | null>(null);
  const [editingTranscript, setEditingTranscript] = useState<CatalogVideoItem | null>(null);
  const [transcriptDraft, setTranscriptDraft] = useState("");
  const [durationDraft, setDurationDraft] = useState<number>(15);

  const getAuthHeaders = useCallback(async (contentType?: string) => {
    const headers: Record<string, string> = {};
    if (contentType) headers["Content-Type"] = contentType;
    try {
      const token = await auth.currentUser?.getIdToken();
      if (token) headers.Authorization = `Bearer ${token}`;
    } catch {
      // handled by response status
    }
    return headers;
  }, []);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const headers = await getAuthHeaders();
      const [catRes, anRes] = await Promise.all([
        fetch("/api/academy/videos/catalog", { headers }),
        fetch("/api/academy/videos/analytics", { headers }),
      ]);
      if (catRes.ok) {
        const cat = await catRes.json();
        setVideos(Array.isArray(cat.videos) ? cat.videos : []);
      } else {
        const err = await catRes.json().catch(() => ({}));
        setBanner({ tone: "err", text: err?.error || "Could not load lesson videos." });
      }
      if (anRes.ok) {
        setAnalytics(await anRes.json());
      }
    } catch {
      setBanner({ tone: "err", text: "Could not reach the server. Tap Refresh to try again." });
    } finally {
      setLoading(false);
    }
  }, [getAuthHeaders]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleUploadFile = async (
    courseId: string,
    kind: "video" | "captions",
    file: File | null
  ) => {
    if (!file) return;
    setBusyId(`${courseId}:${kind}`);
    setBanner(null);
    try {
      const headers = await getAuthHeaders(
        kind === "captions" ? "text/plain" : "video/mp4"
      );
      const res = await fetch(
        `/api/academy/videos/${encodeURIComponent(courseId)}/upload?kind=${kind}`,
        {
          method: "POST",
          headers,
          body: file,
        }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setBanner({ tone: "err", text: data?.error || data?.message || "Upload failed." });
        return;
      }
      setBanner({
        tone: data?.storageDestination === "FIREBASE_STORAGE" ? "ok" : "warn",
        text:
          data?.note ||
          `${kind === "captions" ? "Captions" : "Video"} uploaded successfully (${data?.storageDestination}).`,
      });
      await loadData();
    } catch {
      setBanner({ tone: "err", text: "Upload failed due to a connection problem." });
    } finally {
      setBusyId(null);
    }
  };

  const handlePatchStatus = async (
    courseId: string,
    payload: {
      status?: AcademyVideoStatus;
      storageDestination?: string;
      transcript?: string;
      durationMins?: number;
    },
    successMsg: string
  ) => {
    setBusyId(`${courseId}:patch`);
    setBanner(null);
    try {
      const headers = await getAuthHeaders("application/json");
      const res = await fetch(`/api/academy/videos/${encodeURIComponent(courseId)}/status`, {
        method: "PATCH",
        headers,
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setBanner({ tone: "err", text: data?.message || data?.error || "Update failed." });
        return;
      }
      setBanner({ tone: "ok", text: successMsg });
      setEditingTranscript(null);
      await loadData();
    } catch {
      setBanner({ tone: "err", text: "Could not save changes. Please try again." });
    } finally {
      setBusyId(null);
    }
  };

  const filteredVideos = useMemo(() => {
    return videos.filter((v) => {
      if (levelFilter !== "ALL" && String(v.level) !== levelFilter) return false;
      if (statusFilter !== "ALL" && v.videoStatus !== statusFilter) return false;
      return true;
    });
  }, [videos, levelFilter, statusFilter]);

  const counts = useMemo(() => {
    return {
      total: videos.length || 17,
      approved: videos.filter((v) => v.videoStatus === "approved").length,
      uploaded: videos.filter((v) => v.videoStatus === "uploaded").length,
      missing: videos.filter((v) => v.videoStatus === "missing").length,
    };
  }, [videos]);

  const buildPreviewCourseObj = (item: CatalogVideoItem): TieredAcademyCourse => {
    const found = TIERED_ACADEMY_COURSES.find((c) => c.id === item.courseId);
    if (found) {
      return {
        ...found,
        videoStatus: item.videoStatus,
        videoDurationMins: item.durationMins,
        transcript: item.transcript,
      };
    }
    return {
      id: item.courseId,
      tierId: `TIER_${item.level}` as any,
      tierNumber: item.level,
      orderIndex: item.lessonNumber,
      requiredRankLabel: `Level ${item.level}`,
      title: item.title,
      summary: item.title,
      durationMins: item.durationMins,
      content: item.title,
      nonMedicalGuardrail: "Non-medical assistive care only.",
      keyChecklist: [],
      isPublished: item.videoStatus === "approved",
      level: item.level,
      lessonNumber: item.lessonNumber,
      globalOrder: item.globalOrder,
      displayLabel: item.displayLabel,
      videoStoragePath: item.videoStoragePath,
      captionsStoragePath: item.captionsStoragePath,
      videoDurationMins: item.durationMins,
      videoStatus: item.videoStatus,
      transcript: item.transcript,
    };
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-[#86602B]">
            VACS E-Academy • Head Master
          </p>
          <h1 className="text-xl sm:text-2xl font-bold text-[#212E61] mt-0.5">
            Lesson Videos Manager
          </h1>
          <p className="text-xs sm:text-sm text-[#475569] mt-1">
            Upload, preview, and approve all 17 private lesson videos and captions from your phone or computer.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadData()}
          disabled={loading}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white border border-[#E6EAF0] text-xs font-bold text-[#212E61] hover:bg-[#F7F8FA] cursor-pointer"
        >
          <RefreshCw size={14} className={loading ? "animate-spin" : ""} /> Refresh
        </button>
      </div>

      {/* Read-only fee status notice */}
      <div className="rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs text-[#475569]">
        <span className="inline-flex items-center gap-2">
          <ShieldCheck size={15} className="text-[#212E61] shrink-0" />
          <span>
            Videos stay private. Only students whose fee status is marked <strong>Paid</strong> for a level can watch it.
          </span>
        </span>
        <Link
          to="/admin/hm/tuition"
          className="font-bold text-[#212E61] underline underline-offset-2 hover:text-[#86602B]"
        >
          View Fee Status (Read-Only)
        </Link>
      </div>

      {banner && (
        <div
          className={cn(
            "rounded-xl px-4 py-3 text-xs font-semibold border flex items-center justify-between gap-3",
            banner.tone === "ok"
              ? "bg-[#ECFDF5] border-[#A7F3D0] text-[#065F46]"
              : banner.tone === "warn"
              ? "bg-[#FEF3C7] border-[#FDE68A] text-[#92400E]"
              : "bg-[#FEF2F2] border-[#FECACA] text-[#991B1B]"
          )}
        >
          <span>{banner.text}</span>
          <button type="button" onClick={() => setBanner(null)} className="cursor-pointer">
            <X size={14} />
          </button>
        </div>
      )}

      {/* Summary KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-xl bg-white border border-[#E6EAF0] p-4">
          <p className="text-xs font-semibold text-[#667085]">Total Lessons</p>
          <p className="text-2xl font-bold text-[#212E61] mt-1 tabular-nums">{counts.total}</p>
        </div>
        <div className="rounded-xl bg-white border border-[#E6EAF0] p-4">
          <p className="text-xs font-semibold text-[#065F46]">Approved & Live</p>
          <p className="text-2xl font-bold text-[#065F46] mt-1 tabular-nums">{counts.approved}</p>
        </div>
        <div className="rounded-xl bg-white border border-[#E6EAF0] p-4">
          <p className="text-xs font-semibold text-[#92400E]">Uploaded (Pending)</p>
          <p className="text-2xl font-bold text-[#92400E] mt-1 tabular-nums">{counts.uploaded}</p>
        </div>
        <div className="rounded-xl bg-white border border-[#E6EAF0] p-4">
          <p className="text-xs font-semibold text-[#991B1B]">Missing Videos</p>
          <p className="text-2xl font-bold text-[#991B1B] mt-1 tabular-nums">{counts.missing}</p>
        </div>
      </div>

      {/* Sub-tabs */}
      <div className="flex flex-wrap gap-2 border-b border-[#E6EAF0] pb-2">
        {[
          { id: "videos", label: `All Videos (${counts.total})`, icon: Video },
          { id: "missing", label: `Missing Report (${counts.missing})`, icon: AlertTriangle },
          { id: "analytics", label: "Analytics & Audit", icon: BarChart3 },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id as any)}
              className={cn(
                "inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold cursor-pointer transition-colors",
                active
                  ? "bg-[#212E61] text-white"
                  : "bg-white border border-[#E6EAF0] text-[#475569] hover:bg-[#F7F8FA]"
              )}
            >
              <Icon size={14} /> {tab.label}
            </button>
          );
        })}
      </div>

      {/* Tab: Videos List */}
      {activeTab === "videos" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={levelFilter}
              onChange={(e) => setLevelFilter(e.target.value)}
              className="rounded-xl border border-[#E6EAF0] bg-white px-3 py-2 text-xs font-semibold text-[#212E61]"
            >
              <option value="ALL">All Levels</option>
              <option value="1">Level 1 (4 lessons)</option>
              <option value="2">Level 2 (4 lessons)</option>
              <option value="3">Level 3 (4 lessons)</option>
              <option value="4">Level 4 (5 lessons)</option>
            </select>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="rounded-xl border border-[#E6EAF0] bg-white px-3 py-2 text-xs font-semibold text-[#212E61]"
            >
              <option value="ALL">All Statuses</option>
              <option value="missing">Missing</option>
              <option value="uploaded">Uploaded</option>
              <option value="approved">Approved</option>
            </select>
          </div>

          <div className="grid grid-cols-1 gap-3">
            {filteredVideos.map((item) => {
              const isBusy = busyId?.startsWith(`${item.courseId}:`);
              return (
                <div
                  key={item.courseId}
                  className="rounded-2xl bg-white border border-[#E6EAF0] p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-[#86602B]">
                        {item.displayLabel || formatLevelLessonLabel(item.level, item.lessonNumber)}
                      </p>
                      <h3 className="text-sm sm:text-base font-bold text-[#212E61] mt-0.5">
                        {item.title}
                      </h3>
                      <p className="text-[11px] text-[#667085] mt-1 break-all">
                        Video path: <span className="font-mono">{item.videoStoragePath}</span>
                      </p>
                      <p className="text-[11px] text-[#667085] break-all">
                        Captions path: <span className="font-mono">{item.captionsStoragePath}</span>
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={cn(
                          "px-2.5 py-1 rounded-md text-[11px] font-bold uppercase",
                          item.videoStatus === "approved"
                            ? "bg-[#ECFDF5] text-[#065F46] border border-[#A7F3D0]"
                            : item.videoStatus === "uploaded"
                            ? "bg-[#FEF3C7] text-[#92400E] border border-[#FDE68A]"
                            : "bg-[#FEF2F2] text-[#991B1B] border border-[#FECACA]"
                        )}
                      >
                        {item.videoStatus}
                      </span>
                      {item.hasCaptions && (
                        <span className="px-2 py-1 rounded-md text-[11px] font-semibold bg-[#EEF2FF] text-[#212E61] border border-[#C7D2FE]">
                          SRT Ready
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-[#475569]">
                    <span>Size: {formatBytes(item.fileSizeBytes)}</span>
                    <span>Length: {item.durationMins} min</span>
                    {item.storageDestination && (
                      <span>
                        Stored in:{" "}
                        <strong>
                          {item.storageDestination === "FIREBASE_STORAGE"
                            ? "Firebase Storage"
                            : "Private Server Staging"}
                        </strong>
                      </span>
                    )}
                    {item.approvedBy && <span>Approved by {item.approvedBy}</span>}
                  </div>

                  {/* Phone-friendly action buttons */}
                  <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#E6EAF0]">
                    <label className="inline-flex items-center gap-1.5 px-3 py-2.5 rounded-xl bg-[#212E61] hover:bg-[#19234D] text-white text-xs font-bold cursor-pointer">
                      <Upload size={14} />
                      <span>
                        {busyId === `${item.courseId}:video`
                          ? "Uploading..."
                          : item.videoStatus === "missing"
                          ? "Upload MP4"
                          : "Replace MP4"}
                      </span>
                      <input
                        type="file"
                        accept="video/mp4,.mp4"
                        className="sr-only"
                        disabled={Boolean(isBusy)}
                        onChange={(e) => {
                          const file = e.target.files?.[0] || null;
                          void handleUploadFile(item.courseId, "video", file);
                          e.target.value = "";
                        }}
                      />
                    </label>

                    <label className="inline-flex items-center gap-1.5 px-3 py-2.5 rounded-xl bg-white border border-[#CBD5E1] hover:bg-[#F7F8FA] text-[#212E61] text-xs font-bold cursor-pointer">
                      <Subtitles size={14} />
                      <span>
                        {busyId === `${item.courseId}:captions`
                          ? "Uploading..."
                          : item.hasCaptions
                          ? "Replace SRT"
                          : "Upload SRT"}
                      </span>
                      <input
                        type="file"
                        accept=".srt,.vtt,text/plain"
                        className="sr-only"
                        disabled={Boolean(isBusy)}
                        onChange={(e) => {
                          const file = e.target.files?.[0] || null;
                          void handleUploadFile(item.courseId, "captions", file);
                          e.target.value = "";
                        }}
                      />
                    </label>

                    {item.videoStatus === "missing" && (
                      <button
                        type="button"
                        disabled={Boolean(isBusy)}
                        onClick={() =>
                          void handlePatchStatus(
                            item.courseId,
                            { status: "uploaded", storageDestination: "FIREBASE_STORAGE" },
                            `${item.displayLabel} marked as uploaded to Firebase Storage.`
                          )
                        }
                        className="inline-flex items-center gap-1.5 px-3 py-2.5 rounded-xl bg-[#FEF3C7] text-[#92400E] border border-[#FDE68A] text-xs font-bold cursor-pointer"
                      >
                        Mark Uploaded
                      </button>
                    )}

                    {item.videoStatus !== "missing" && (
                      <button
                        type="button"
                        onClick={() => setPreviewCourse(item)}
                        className="inline-flex items-center gap-1.5 px-3 py-2.5 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] text-[#212E61] text-xs font-bold cursor-pointer"
                      >
                        <Eye size={14} /> Preview
                      </button>
                    )}

                    {item.videoStatus === "uploaded" && (
                      <button
                        type="button"
                        disabled={Boolean(isBusy)}
                        onClick={() =>
                          void handlePatchStatus(
                            item.courseId,
                            { status: "approved" },
                            `${item.displayLabel} approved and live for paid students.`
                          )
                        }
                        className="inline-flex items-center gap-1.5 px-3 py-2.5 rounded-xl bg-[#059669] hover:bg-[#047857] text-white text-xs font-bold cursor-pointer"
                      >
                        <CheckCircle2 size={14} /> Approve & Publish
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        setEditingTranscript(item);
                        setTranscriptDraft(item.transcript || "");
                        setDurationDraft(item.durationMins || 15);
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-2.5 rounded-xl bg-white border border-[#E6EAF0] text-[#475569] text-xs font-semibold cursor-pointer"
                    >
                      <FileText size={14} /> Notes / Length
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Tab: Missing Video Report */}
      {activeTab === "missing" && (
        <div className="rounded-2xl bg-white border border-[#E6EAF0] overflow-hidden">
          <div className="p-4 border-b border-[#E6EAF0]">
            <h2 className="text-sm sm:text-base font-bold text-[#212E61]">
              Missing Video Report
            </h2>
            <p className="text-xs text-[#667085] mt-0.5">
              These lessons still need an MP4 file uploaded.
            </p>
          </div>
          {!analytics || analytics.missingReport.length === 0 ? (
            <div className="p-8 text-center text-sm text-[#065F46] font-semibold">
              All 17 lesson videos are uploaded.
            </div>
          ) : (
            <div className="divide-y divide-[#E6EAF0]">
              {analytics.missingReport.map((m) => (
                <div key={m.courseId} className="p-4 flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-[#86602B]">{m.displayLabel}</p>
                    <p className="text-sm font-bold text-[#212E61]">{m.title}</p>
                    <p className="text-[11px] font-mono text-[#667085] break-all mt-0.5">
                      {m.expectedStoragePath}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveTab("videos")}
                    className="px-3 py-2 rounded-xl bg-[#212E61] text-white text-xs font-bold cursor-pointer"
                  >
                    Upload Now
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Tab: Analytics & Signed URL Audit */}
      {activeTab === "analytics" && (
        <div className="space-y-5">
          <div className="rounded-2xl bg-white border border-[#E6EAF0] overflow-x-auto">
            <div className="p-4 border-b border-[#E6EAF0]">
              <h2 className="text-sm sm:text-base font-bold text-[#212E61]">
                Watch & Quiz Analytics (All 17 Lessons)
              </h2>
            </div>
            <table className="w-full text-left text-xs min-w-[680px]">
              <thead className="bg-[#F7F8FA] text-[#475569] border-b border-[#E6EAF0]">
                <tr>
                  <th className="px-4 py-3 font-bold">Lesson</th>
                  <th className="px-3 py-3 font-bold">Status</th>
                  <th className="px-3 py-3 font-bold">Starts</th>
                  <th className="px-3 py-3 font-bold">Completed</th>
                  <th className="px-3 py-3 font-bold">Avg Drop-Off</th>
                  <th className="px-3 py-3 font-bold">Quiz Passed After Video</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E6EAF0]">
                {(analytics?.lessons || []).map((row) => (
                  <tr key={row.courseId}>
                    <td className="px-4 py-3">
                      <p className="font-bold text-[#86602B] text-[11px]">{row.displayLabel}</p>
                      <p className="font-semibold text-[#212E61]">{row.title}</p>
                    </td>
                    <td className="px-3 py-3 uppercase font-bold text-[11px]">{row.videoStatus}</td>
                    <td className="px-3 py-3 tabular-nums">{row.starts}</td>
                    <td className="px-3 py-3 tabular-nums">
                      {row.completions} ({row.completionRatePct}%)
                    </td>
                    <td className="px-3 py-3 tabular-nums">
                      {row.avgDropOffPct !== null ? `${row.avgDropOffPct}% (${row.avgDropOffSec}s)` : "—"}
                    </td>
                    <td className="px-3 py-3 tabular-nums">{row.quizPassedAfterVideo}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="rounded-2xl bg-white border border-[#E6EAF0] overflow-x-auto">
            <div className="p-4 border-b border-[#E6EAF0]">
              <h2 className="text-sm sm:text-base font-bold text-[#212E61]">
                Recent Signed-Link Activity
              </h2>
              <p className="text-xs text-[#667085] mt-0.5">
                Every issued and blocked video request is logged here.
              </p>
            </div>
            <table className="w-full text-left text-xs min-w-[600px]">
              <thead className="bg-[#F7F8FA] text-[#475569] border-b border-[#E6EAF0]">
                <tr>
                  <th className="px-4 py-2.5 font-bold">Time</th>
                  <th className="px-3 py-2.5 font-bold">User</th>
                  <th className="px-3 py-2.5 font-bold">Lesson</th>
                  <th className="px-3 py-2.5 font-bold">Result</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E6EAF0]">
                {(analytics?.auditLogs || []).length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-4 py-6 text-center text-[#667085]">
                      No video access requests logged yet.
                    </td>
                  </tr>
                ) : (
                  (analytics?.auditLogs || []).slice(0, 30).map((log) => (
                    <tr key={log.id}>
                      <td className="px-4 py-2.5 tabular-nums text-[#667085]">
                        {new Date(log.issued_at_iso).toLocaleString("en-NG")}
                      </td>
                      <td className="px-3 py-2.5">
                        {log.actor_email} <span className="text-[#667085]">({log.actor_role})</span>
                      </td>
                      <td className="px-3 py-2.5">
                        {formatLevelLessonLabel(log.level, log.lesson_number)}
                      </td>
                      <td className="px-3 py-2.5 font-bold">{log.access_result}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Preview Modal */}
      {previewCourse && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-3xl w-full overflow-hidden shadow-2xl">
            <div className="px-4 py-3 border-b border-[#E6EAF0] flex items-center justify-between">
              <p className="text-sm font-bold text-[#212E61]">
                Preview • {previewCourse.displayLabel}
              </p>
              <button
                type="button"
                onClick={() => setPreviewCourse(null)}
                className="p-1.5 rounded-lg hover:bg-[#F7F8FA] cursor-pointer"
                aria-label="Close preview"
              >
                <X size={18} />
              </button>
            </div>
            <div className="p-4">
              <LessonVideoPlayer
                course={buildPreviewCourseObj(previewCourse)}
                userId={user?.uid}
                userName={user?.fullName || user?.email}
                userRole={user?.role || "HM"}
                previewMode
              />
            </div>
          </div>
        </div>
      )}

      {/* Transcript / Length Modal */}
      {editingTranscript && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-sm sm:text-base font-bold text-[#212E61]">
                {editingTranscript.displayLabel} • Notes & Length
              </h3>
              <button
                type="button"
                onClick={() => setEditingTranscript(null)}
                className="p-1.5 rounded-lg hover:bg-[#F7F8FA] cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>
            <div className="space-y-2">
              <label className="text-xs font-bold text-[#212E61] block">
                Video Length (minutes)
              </label>
              <input
                type="number"
                min={1}
                max={180}
                value={durationDraft}
                onChange={(e) => setDurationDraft(Number(e.target.value) || 15)}
                className="w-28 rounded-xl border border-[#CBD5E1] px-3 py-2 text-xs font-semibold"
              />
            </div>
            <div className="space-y-2">
              <label className="text-xs font-bold text-[#212E61] block">
                Plain-Text Transcript (shown under player)
              </label>
              <textarea
                rows={7}
                value={transcriptDraft}
                onChange={(e) => setTranscriptDraft(e.target.value)}
                placeholder="Paste the lesson transcript here for learners who want to read along..."
                className="w-full rounded-xl border border-[#CBD5E1] p-3 text-xs leading-relaxed"
              />
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingTranscript(null)}
                className="px-4 py-2 rounded-xl border border-[#E6EAF0] text-xs font-bold text-[#475569] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busyId === `${editingTranscript.courseId}:patch`}
                onClick={() =>
                  void handlePatchStatus(
                    editingTranscript.courseId,
                    { transcript: transcriptDraft, durationMins: durationDraft },
                    `Saved transcript and length for ${editingTranscript.displayLabel}.`
                  )
                }
                className="px-4 py-2 rounded-xl bg-[#212E61] text-white text-xs font-bold cursor-pointer"
              >
                Save Changes
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
