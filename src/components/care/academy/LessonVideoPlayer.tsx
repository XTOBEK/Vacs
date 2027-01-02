import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Clock,
  Lock,
  Play,
  RefreshCw,
  ShieldCheck,
  Subtitles,
  Video,
  Wifi,
} from "lucide-react";
import { auth } from "../../../lib/firebase";
import {
  ACADEMY_VIDEO_WATCH_THRESHOLD_PCT,
  formatLevelLessonLabel,
  getNextVideoLesson,
  getPreviousVideoLesson,
  type AcademyVideoStatus,
} from "../../../lib/academyVideoManifest";
import { type TieredAcademyCourse } from "../../../lib/academyTieredCurriculum";
import { cn } from "../../../lib/utils";

interface LessonVideoProgress {
  lastPositionSec: number;
  maxPositionSec: number;
  durationSec: number;
  watchPct: number;
  completed: boolean;
  quizPassedAfterVideo?: boolean;
}

interface SignedUrlResponse {
  videoUrl: string;
  captionsUrl?: string | null;
  hasCaptions?: boolean;
  captionsFile?: string;
  expiresAtIso: string;
  ttlSeconds: number;
  deliveryMode: "FIREBASE_SIGNED_URL" | "LOCAL_SIGNED_STREAM";
  displayLabel: string;
  durationMins: number;
  transcript?: string;
  watermarkLabel: string;
  progress?: LessonVideoProgress | null;
}

interface LessonVideoPlayerProps {
  course: TieredAcademyCourse;
  userId?: string;
  userName?: string;
  userRole?: string;
  previewMode?: boolean;
  onProgressUpdated?: (progress: LessonVideoProgress) => void;
  onSelectLesson?: (courseId: string) => void;
  className?: string;
}

function formatSeconds(sec: number): string {
  const s = Math.max(0, Math.floor(sec || 0));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${String(rem).padStart(2, "0")}`;
}

export default function LessonVideoPlayer({
  course,
  userId,
  userName,
  userRole,
  previewMode = false,
  onProgressUpdated,
  onSelectLesson,
  className,
}: LessonVideoPlayerProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const lastSavedAtRef = useRef<number>(0);

  const [loading, setLoading] = useState(false);
  const [signed, setSigned] = useState<SignedUrlResponse | null>(null);
  const [accessError, setAccessError] = useState<{ code: string; message: string } | null>(null);
  const [progress, setProgress] = useState<LessonVideoProgress>({
    lastPositionSec: 0,
    maxPositionSec: 0,
    durationSec: 0,
    watchPct: 0,
    completed: false,
  });
  const [showTranscript, setShowTranscript] = useState(false);
  const [resumedOnce, setResumedOnce] = useState(false);
  // Default off so learners don't see duplicate text over burned-in English subtitles;
  // learners can toggle extra CC subtitles On whenever an .srt file is attached.
  const [captionsOn, setCaptionsOn] = useState(false);
  const [watermarkTime, setWatermarkTime] = useState(() =>
    new Date().toLocaleTimeString("en-NG", { hour: "2-digit", minute: "2-digit" })
  );

  const level = (course.level || 1) as 1 | 2 | 3 | 4;
  const lessonNumber = course.lessonNumber || course.orderIndex || 1;
  const displayLabel = course.displayLabel || formatLevelLessonLabel(level, lessonNumber);
  const nextLesson = useMemo(() => getNextVideoLesson(course.id), [course.id]);
  const prevLesson = useMemo(() => getPreviousVideoLesson(course.id), [course.id]);
  const videoStatus: AcademyVideoStatus = course.videoStatus || "missing";

  // Refresh watermark timestamp every 60s
  useEffect(() => {
    const id = window.setInterval(() => {
      setWatermarkTime(
        new Date().toLocaleTimeString("en-NG", { hour: "2-digit", minute: "2-digit" })
      );
    }, 60_000);
    return () => window.clearInterval(id);
  }, []);

  // Reset player state when switching lessons
  useEffect(() => {
    setSigned(null);
    setAccessError(null);
    setResumedOnce(false);
    setShowTranscript(false);
    setCaptionsOn(false);
    setProgress({
      lastPositionSec: 0,
      maxPositionSec: 0,
      durationSec: 0,
      watchPct: 0,
      completed: false,
    });
  }, [course.id]);

  const getAuthHeaders = useCallback(async (): Promise<Record<string, string>> => {
    const headers: Record<string, string> = { "Content-Type": "application/json" };
    try {
      const token = await auth.currentUser?.getIdToken();
      if (token) headers.Authorization = `Bearer ${token}`;
    } catch {
      // let server return 401 cleanly
    }
    return headers;
  }, []);

  // Load saved video URL only when learner taps Play (mobile data-saver friendly)
  const requestSignedStream = useCallback(async () => {
    setLoading(true);
    setAccessError(null);
    try {
      const headers = await getAuthHeaders();
      const res = await fetch(
        `/api/academy/videos/${encodeURIComponent(course.id)}/signed-url`,
        { method: "POST", headers }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setAccessError({
          code: data?.error || "ACCESS_DENIED",
          message:
            data?.message ||
            "This lesson video is not available for your account yet.",
        });
        setSigned(null);
        return;
      }
      setSigned(data as SignedUrlResponse);
      setResumedOnce(false);
      if (data?.progress) {
        const nextProg: LessonVideoProgress = {
          lastPositionSec: Number(data.progress.lastPositionSec || 0),
          maxPositionSec: Number(data.progress.maxPositionSec || 0),
          durationSec: Number(data.progress.durationSec || 0),
          watchPct: Number(data.progress.watchPct || 0),
          completed: Boolean(data.progress.completed),
          quizPassedAfterVideo: Boolean(data.progress.quizPassedAfterVideo),
        };
        setProgress(nextProg);
        onProgressUpdated?.(nextProg);
      }
    } catch {
      setAccessError({
        code: "NETWORK_ERROR",
        message: "Could not reach the video server. Please check your internet and try again.",
      });
    } finally {
      setLoading(false);
    }
  }, [course.id, getAuthHeaders, onProgressUpdated]);

  const syncProgress = useCallback(
    async (positionSec: number, durationSec: number, force = false) => {
      if (previewMode) return;
      const now = Date.now();
      if (!force && now - lastSavedAtRef.current < 10_000) return;
      if (!durationSec || durationSec <= 0) return;
      lastSavedAtRef.current = now;
      try {
        const headers = await getAuthHeaders();
        const res = await fetch(
          `/api/academy/videos/${encodeURIComponent(course.id)}/progress`,
          {
            method: "POST",
            headers,
            body: JSON.stringify({
              lastPositionSec: Math.round(positionSec),
              durationSec: Math.round(durationSec),
              markStarted: true,
            }),
          }
        );
        if (res.ok) {
          const data = await res.json();
          if (data?.progress) {
            const updated: LessonVideoProgress = {
              lastPositionSec: Number(data.progress.lastPositionSec || 0),
              maxPositionSec: Number(data.progress.maxPositionSec || 0),
              durationSec: Number(data.progress.durationSec || 0),
              watchPct: Number(data.progress.watchPct || 0),
              completed: Boolean(data.progress.completed),
              quizPassedAfterVideo: Boolean(data.progress.quizPassedAfterVideo),
            };
            setProgress(updated);
            onProgressUpdated?.(updated);
          }
        }
      } catch {
        // retry on next interval
      }
    },
    [course.id, getAuthHeaders, onProgressUpdated, previewMode]
  );

  // Sync captions track mode reliably (handles async track load too)
  const applyTrackMode = useCallback((show: boolean) => {
    const el = videoRef.current;
    if (!el || !el.textTracks) return;
    for (let i = 0; i < el.textTracks.length; i += 1) {
      el.textTracks[i].mode = show ? "showing" : "disabled";
    }
  }, []);

  useEffect(() => {
    applyTrackMode(Boolean(signed?.captionsUrl && captionsOn));
  }, [applyTrackMode, captionsOn, signed?.captionsUrl]);

  const handleLoadedMetadata = () => {
    const el = videoRef.current;
    if (!el) return;
    if (!resumedOnce && progress.lastPositionSec > 5 && progress.lastPositionSec < el.duration - 5) {
      try {
        el.currentTime = progress.lastPositionSec;
      } catch {
        // ignore seek failure on initial buffer
      }
      setResumedOnce(true);
    }
    applyTrackMode(Boolean(signed?.captionsUrl && captionsOn));
  };

  const handleTimeUpdate = () => {
    const el = videoRef.current;
    if (!el || !el.duration) return;
    const localMax = Math.max(progress.maxPositionSec, el.currentTime);
    const localPct = Math.min(100, Math.round((localMax / el.duration) * 100));
    setProgress((prev) => ({
      ...prev,
      lastPositionSec: el.currentTime,
      maxPositionSec: localMax,
      durationSec: el.duration,
      watchPct: Math.max(prev.watchPct, localPct),
    }));
    void syncProgress(el.currentTime, el.duration, false);
  };

  const handlePauseOrEnd = () => {
    const el = videoRef.current;
    if (!el || !el.duration) return;
    void syncProgress(el.currentTime, el.duration, true);
  };

  const watermarkText =
    signed?.watermarkLabel ||
    `${userName || userId || "VACS Learner"}${userRole ? ` • ${userRole}` : ""}`;
  const transcriptText = signed?.transcript || course.transcript || "";
  const pct = Math.min(100, Math.round(progress.watchPct || 0));
  const metThreshold = pct >= ACADEMY_VIDEO_WATCH_THRESHOLD_PCT || progress.completed;

  return (
    <div
      className={cn(
        "rounded-2xl border border-[#E6EAF0] bg-white overflow-hidden shadow-xs",
        className
      )}
    >
      {/* Header strip */}
      <div className="px-4 py-3 bg-[#F7F8FA] border-b border-[#E6EAF0] flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-[#212E61] text-[#CEA663] flex items-center justify-center shrink-0">
            <Video size={16} />
          </div>
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#86602B]">
              {displayLabel}
            </p>
            <p className="text-xs sm:text-sm font-bold text-[#212E61] truncate">
              {course.title}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 text-[11px] font-semibold text-[#475569]">
          <span className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-white border border-[#E6EAF0] tabular-nums">
            <Clock size={12} /> {course.videoDurationMins || course.durationMins} min
          </span>
          {metThreshold && (
            <span className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-[#ECFDF5] text-[#065F46] border border-[#A7F3D0]">
              <CheckCircle2 size={12} /> Video Done
            </span>
          )}
        </div>
      </div>

      {/* Responsive 16:9 Stage */}
      <div className="relative aspect-video w-full bg-[#131B3A] overflow-hidden">
        {signed?.videoUrl ? (
          <>
            <video
              ref={videoRef}
              key={signed.videoUrl}
              src={signed.videoUrl}
              controls
              controlsList="nodownload"
              disablePictureInPicture
              preload="metadata"
              playsInline
              onLoadedMetadata={handleLoadedMetadata}
              onTimeUpdate={handleTimeUpdate}
              onPause={handlePauseOrEnd}
              onEnded={handlePauseOrEnd}
              onContextMenu={(e) => e.preventDefault()}
              className="w-full h-full object-contain bg-black"
            >
              {signed.captionsUrl && (
                <track
                  kind="subtitles"
                  srcLang="en"
                  label="English"
                  src={signed.captionsUrl}
                  onLoad={() => applyTrackMode(captionsOn)}
                />
              )}
              Your browser does not support video playback.
            </video>

            {/* Student ID Watermark Overlay */}
            <div
              aria-hidden="true"
              className="pointer-events-none select-none absolute top-3 right-3 px-2.5 py-1 rounded-md bg-[#212E61]/55 text-white/75 text-[10px] sm:text-xs font-semibold tracking-wide backdrop-blur-[1px]"
            >
              {watermarkText} • {watermarkTime}
            </div>
            <div
              aria-hidden="true"
              className="pointer-events-none select-none absolute bottom-12 left-3 text-white/30 text-[10px] font-bold tracking-wider uppercase"
            >
              VACS E-Academy • Protected Lesson
            </div>
          </>
        ) : (
          /* Branded pre-play / missing / locked fallback card (never a broken <video> tag) */
          <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center bg-gradient-to-br from-[#212E61] via-[#1B2650] to-[#131B3A] text-white">
            {accessError ? (
              <>
                <div className="w-12 h-12 rounded-2xl bg-[#CEA663]/15 border border-[#CEA663]/40 text-[#CEA663] flex items-center justify-center mb-3">
                  {accessError.code === "LEVEL_UNPAID" || accessError.code === "FORBIDDEN_ROLE" ? (
                    <Lock size={22} />
                  ) : (
                    <Video size={22} />
                  )}
                </div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#CEA663]">
                  {displayLabel}
                </p>
                <h5 className="text-sm sm:text-base font-bold mt-1 max-w-md">
                  {accessError.code === "LEVEL_UNPAID"
                    ? `Level ${level} Tuition Required`
                    : accessError.code === "VIDEO_MISSING" || accessError.code === "VIDEO_FILE_MISSING"
                    ? "Lesson Video Coming Soon"
                    : accessError.code === "VIDEO_NOT_APPROVED"
                    ? "Video Awaiting Approval"
                    : "Video Access Locked"}
                </h5>
                <p className="text-xs text-white/80 mt-1.5 max-w-md leading-relaxed">
                  {accessError.message}
                </p>
                <button
                  type="button"
                  onClick={requestSignedStream}
                  disabled={loading}
                  className="mt-4 inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 text-xs font-bold text-white cursor-pointer transition-colors"
                >
                  <RefreshCw size={14} className={loading ? "animate-spin" : ""} />
                  Check Again
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={requestSignedStream}
                  disabled={loading}
                  className="w-16 h-16 rounded-full bg-[#CEA663] hover:bg-[#D9B472] text-[#212E61] flex items-center justify-center shadow-lg transition-transform active:scale-95 cursor-pointer disabled:opacity-60"
                  aria-label={`Play ${displayLabel}: ${course.title}`}
                >
                  {loading ? (
                    <RefreshCw size={24} className="animate-spin" />
                  ) : (
                    <Play size={26} className="ml-0.5 fill-current" />
                  )}
                </button>
                <p className="text-xs font-bold uppercase tracking-wider text-[#CEA663] mt-4">
                  {displayLabel}
                </p>
                <p className="text-sm sm:text-base font-bold text-white mt-0.5 max-w-md">
                  {loading ? "Preparing secure video stream..." : "Tap Play to Start Lesson Video"}
                </p>
                <p className="text-[11px] text-white/75 mt-1.5 max-w-sm">
                  {videoStatus === "missing" && !previewMode
                    ? "If this lesson video is still being prepared, you can continue reading the study chapters below."
                    : progress.lastPositionSec > 5
                    ? `Resume where you stopped (${formatSeconds(progress.lastPositionSec)}).`
                    : "Private streaming link refreshes automatically for enrolled learners."}
                </p>
              </>
            )}
          </div>
        )}
      </div>

      {/* Controls / Progress / Data Saver bar */}
      <div className="p-4 space-y-3 bg-white">
        {/* Mobile Data-Saver notice + caption toggle */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
          <span className="inline-flex items-center gap-1.5 text-[#475569]">
            <Wifi size={13} className="text-[#86602B]" />
            <span>Data Saver: video loads only when you tap Play.</span>
          </span>
          <div className="flex flex-wrap items-center gap-2">
            {signed?.captionsUrl ? (
              <button
                type="button"
                onClick={() => setCaptionsOn((v) => !v)}
                className={cn(
                  "inline-flex items-center gap-1 px-2.5 py-1 rounded-md border font-semibold cursor-pointer transition-colors",
                  captionsOn
                    ? "bg-[#212E61] text-white border-[#212E61]"
                    : "bg-[#F7F8FA] text-[#475569] border-[#E6EAF0]"
                )}
              >
                <Subtitles size={12} /> CC {captionsOn ? "On" : "Off"}
              </button>
            ) : (
              <span
                className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-[#F7F8FA] text-[#475569] border border-[#E6EAF0] font-medium"
                title={
                  previewMode && signed?.captionsFile
                    ? `Optional external caption file not added yet: ${signed.captionsFile}`
                    : "Subtitles are built directly into the lesson video."
                }
              >
                <Subtitles size={12} />
                {previewMode && signed?.captionsFile && !signed.hasCaptions
                  ? "Burned-in captions (no .srt yet)"
                  : "Burned-in subtitles"}
              </span>
            )}
            <span className="inline-flex items-center gap-1 text-[#065F46] font-semibold">
              <ShieldCheck size={12} /> Protected Stream
            </span>
          </div>
        </div>

        {/* Watch Progress Bar (80% threshold) */}
        {!previewMode && (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[11px] font-semibold">
              <span className="text-[#212E61]">
                Video Progress: <span className="tabular-nums">{pct}%</span>
              </span>
              <span className={metThreshold ? "text-[#065F46]" : "text-[#86602B]"}>
                {metThreshold
                  ? `Goal met (${ACADEMY_VIDEO_WATCH_THRESHOLD_PCT}%+ watched)`
                  : `Watch at least ${ACADEMY_VIDEO_WATCH_THRESHOLD_PCT}% to finish this lesson`}
              </span>
            </div>
            <div className="h-2 w-full rounded-full bg-[#E6EAF0] overflow-hidden relative">
              <div
                className={cn(
                  "h-full rounded-full transition-all duration-300",
                  metThreshold ? "bg-[#059669]" : "bg-[#212E61]"
                )}
                style={{ width: `${pct}%` }}
              />
              <div
                aria-hidden="true"
                className="absolute top-0 bottom-0 w-0.5 bg-[#CEA663]"
                style={{ left: `${ACADEMY_VIDEO_WATCH_THRESHOLD_PCT}%` }}
                title={`${ACADEMY_VIDEO_WATCH_THRESHOLD_PCT}% watch requirement`}
              />
            </div>
          </div>
        )}

        {/* Next / Previous lesson navigation */}
        {onSelectLesson && (prevLesson || nextLesson) && (
          <div className="pt-2 border-t border-[#E6EAF0] flex flex-wrap items-center justify-between gap-2">
            {prevLesson ? (
              <button
                type="button"
                onClick={() => onSelectLesson(prevLesson.courseId)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] hover:bg-[#EEF2F6] text-xs font-semibold text-[#212E61] cursor-pointer"
              >
                <ChevronLeft size={14} />
                <span>
                  {formatLevelLessonLabel(prevLesson.level, prevLesson.lesson)}
                </span>
              </button>
            ) : (
              <span />
            )}
            {nextLesson && (
              <button
                type="button"
                onClick={() => onSelectLesson(nextLesson.courseId)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#212E61] hover:bg-[#19234D] text-xs font-bold text-white cursor-pointer"
              >
                <span>
                  Next: {formatLevelLessonLabel(nextLesson.level, nextLesson.lesson)}
                </span>
                <ChevronRight size={14} />
              </button>
            )}
          </div>
        )}

        {/* Transcript Accordion */}
        {transcriptText && (
          <div className="border-t border-[#E6EAF0] pt-2">
            <button
              type="button"
              onClick={() => setShowTranscript((v) => !v)}
              className="w-full flex items-center justify-between py-1.5 text-xs font-bold text-[#212E61] cursor-pointer"
            >
              <span>Lesson Transcript</span>
              {showTranscript ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
            </button>
            {showTranscript && (
              <div className="mt-2 p-3 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] text-xs text-[#334155] leading-relaxed whitespace-pre-wrap max-h-60 overflow-y-auto">
                {transcriptText}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
