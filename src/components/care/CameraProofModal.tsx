import React, { useEffect, useRef, useState } from "react";
import {
  Camera,
  CheckCircle2,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  SwitchCamera,
  X,
} from "lucide-react";
import { Button } from "../ui/Button";
import {
  formatWatTime,
  getWatNowIso,
  getWatNowMs,
} from "../../lib/nigeriaTime";
import type { ActivityProofRecord } from "../../lib/vacsTypes";
import { getAuthenticatedHeaders } from "../../lib/rbac";

interface CameraProofModalProps {
  isOpen: boolean;
  activityKey: string;
  activityLabel: string;
  shiftId: string;
  caregiverId: string;
  caregiverName: string;
  clientName: string;
  onClose: () => void;
  onCaptureConfirmed: (proof: ActivityProofRecord) => void;
}

export default function CameraProofModal({
  isOpen,
  activityKey,
  activityLabel,
  shiftId,
  caregiverId,
  caregiverName,
  clientName,
  onClose,
  onCaptureConfirmed,
}: CameraProofModalProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const requestIdRef = useRef(0);

  const [cameraState, setCameraState] = useState<
    "INITIALIZING" | "LIVE" | "UNAVAILABLE"
  >("INITIALIZING");
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [facingMode, setFacingMode] = useState<"environment" | "user">(
    "environment"
  );
  const [videoDevices, setVideoDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState<string>("");
  const [capturedUrl, setCapturedUrl] = useState<string | null>(null);
  const [capturedWat, setCapturedWat] = useState<string>("");
  const [capturedIso, setCapturedIso] = useState<string>("");
  const [note, setNote] = useState("");
  const [rejectionNotice, setRejectionNotice] = useState<string | null>(null);
  const [challengeNonce, setChallengeNonce] = useState<string | undefined>(undefined);

  const stopCamera = () => {
    requestIdRef.current += 1;
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  };

  const attachStreamToVideo = async (stream: MediaStream) => {
    const video = videoRef.current;
    if (!video) return;
    if (video.srcObject !== stream) {
      video.srcObject = stream;
    }
    try {
      await video.play();
    } catch {
      // autoplay handled by muted + playsInline attributes
    }
  };

  const acquireCameraStream = async (
    preferredFacing: "environment" | "user",
    explicitDeviceId?: string
  ): Promise<MediaStream> => {
    if (explicitDeviceId) {
      return navigator.mediaDevices.getUserMedia({
        video: { deviceId: { exact: explicitDeviceId } },
        audio: false,
      });
    }

    try {
      return await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: preferredFacing },
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
        audio: false,
      });
    } catch (firstErr: any) {
      if (
        firstErr?.name === "OverconstrainedError" ||
        firstErr?.name === "NotFoundError"
      ) {
        return navigator.mediaDevices.getUserMedia({
          video: true,
          audio: false,
        });
      }
      throw firstErr;
    }
  };

  const startCamera = async (
    preferredFacing = facingMode,
    explicitDeviceId = selectedDeviceId
  ) => {
    stopCamera();
    const currentReqId = ++requestIdRef.current;
    setCameraState("INITIALIZING");
    setCameraError(null);
    setRejectionNotice(null);

    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices ||
      !navigator.mediaDevices.getUserMedia
    ) {
      setCameraState("UNAVAILABLE");
      setCameraError(
        "Live camera API (getUserMedia) is unavailable in this browser or requires HTTPS. Gallery uploads remain strictly blocked."
      );
      return;
    }

    try {
      const stream = await acquireCameraStream(
        preferredFacing,
        explicitDeviceId || undefined
      );
      if (currentReqId !== requestIdRef.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      streamRef.current = stream;
      setCameraState("LIVE");
      await attachStreamToVideo(stream);

      try {
        const allDevices = await navigator.mediaDevices.enumerateDevices();
        if (currentReqId !== requestIdRef.current) return;
        const cams = allDevices.filter((d) => d.kind === "videoinput");
        setVideoDevices(cams);
        const activeTrackDeviceId =
          stream.getVideoTracks()[0]?.getSettings()?.deviceId || "";
        if (activeTrackDeviceId && !explicitDeviceId) {
          setSelectedDeviceId(activeTrackDeviceId);
        }
      } catch {
        // device enumeration optional
      }
    } catch (err: any) {
      if (currentReqId !== requestIdRef.current) return;
      setCameraState("UNAVAILABLE");
      const errName = err?.name || "";
      if (errName === "NotAllowedError" || errName === "PermissionDeniedError") {
        setCameraError(
          "Camera permission was denied by your browser or device settings. Allow camera access for this site, then tap 'Allow & Open Live Camera'."
        );
      } else if (errName === "NotFoundError" || errName === "DevicesNotFoundError") {
        setCameraError(
          "No active camera hardware was detected on this device. Connect or enable your device camera and tap 'Allow & Open Live Camera'."
        );
      } else if (errName === "NotReadableError" || errName === "TrackStartError") {
        setCameraError(
          "Your camera is currently busy in another app. Close other camera apps and tap 'Allow & Open Live Camera'."
        );
      } else {
        setCameraError(
          `Could not start live device camera (${err?.message || errName || "Permission blocked"}). Gallery & file uploads remain disabled.`
        );
      }
    }
  };

  // Re-attach stream cleanly once React renders the <video> element in LIVE state
  useEffect(() => {
    if (cameraState === "LIVE" && streamRef.current && videoRef.current) {
      attachStreamToVideo(streamRef.current);
    }
  }, [cameraState]);

  useEffect(() => {
    if (!isOpen) {
      stopCamera();
      setCapturedUrl(null);
      setNote("");
      setRejectionNotice(null);
      setChallengeNonce(undefined);
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const headers = await getAuthenticatedHeaders({ "Content-Type": "application/json" });
        const res = await fetch("/api/shifts/camera-challenge", {
          method: "POST",
          headers,
          body: JSON.stringify({ shiftId, activityKey }),
        });
        const data = await res.json().catch(() => ({}));
        if (!cancelled && res.ok && data?.challengeNonce) {
          setChallengeNonce(String(data.challengeNonce));
        }
      } catch {
        // non-blocking in offline mode
      }
    })();
    startCamera(facingMode, selectedDeviceId);
    return () => {
      cancelled = true;
      stopCamera();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, activityKey]);

  if (!isOpen) return null;

  const handleSwitchCamera = () => {
    if (videoDevices.length > 1 && selectedDeviceId) {
      const idx = videoDevices.findIndex((d) => d.deviceId === selectedDeviceId);
      const nextCam = videoDevices[(idx + 1) % videoDevices.length];
      setSelectedDeviceId(nextCam.deviceId);
      startCamera(facingMode, nextCam.deviceId);
      return;
    }
    const nextFacing = facingMode === "environment" ? "user" : "environment";
    setFacingMode(nextFacing);
    setSelectedDeviceId("");
    startCamera(nextFacing, "");
  };

  const stampAndCompressCanvas = (
    drawSource: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
    srcW: number,
    srcH: number
  ) => {
    const maxW = 640;
    const scale = Math.min(1, maxW / Math.max(1, srcW));
    const w = Math.max(320, Math.round(srcW * scale));
    const h = Math.max(240, Math.round(srcH * scale));

    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;

    drawSource(ctx, w, h);

    // Burn WAT timestamp & activity watermark into the proof image
    const nowMs = getWatNowMs();
    const watStamp = formatWatTime(nowMs, true);
    const isoStamp = new Date(nowMs).toISOString();

    ctx.fillStyle = "rgba(33, 46, 97, 0.90)";
    ctx.fillRect(0, h - 42, w, 42);
    ctx.fillStyle = "#FFFFFF";
    ctx.font = "bold 13px sans-serif";
    ctx.fillText(
      `VACS LIVE CAMERA PROOF · ${activityLabel.toUpperCase()}`,
      12,
      h - 24
    );
    ctx.font = "600 12px monospace";
    ctx.fillStyle = "#A3C7CF";
    ctx.fillText(
      `${watStamp} · Shift ${shiftId}${challengeNonce ? ` · ${challengeNonce.slice(0, 8)}` : ""}`,
      12,
      h - 8
    );

    const dataUrl = canvas.toDataURL("image/jpeg", 0.72);
    return { dataUrl, watStamp, isoStamp };
  };

  const handleSnapLiveFrame = () => {
    const video = videoRef.current;
    if (!video || video.readyState < 2 || video.videoWidth === 0) {
      setRejectionNotice(
        "Live camera stream is still initializing. Wait a moment for the video preview to appear."
      );
      return;
    }
    const result = stampAndCompressCanvas(
      (ctx, w, h) => ctx.drawImage(video, 0, 0, w, h),
      video.videoWidth || 640,
      video.videoHeight || 480
    );
    if (!result) return;
    setCapturedUrl(result.dataUrl);
    setCapturedWat(result.watStamp);
    setCapturedIso(result.isoStamp);
    setRejectionNotice(null);
    stopCamera();
  };

  const handleConfirmProof = () => {
    if (!capturedUrl) return;
    const nowIso = capturedIso || getWatNowIso();
    const nowWat = capturedWat || formatWatTime(nowIso, true);
    onCaptureConfirmed({
      id: `PROOF-${Date.now()}`,
      activityKey,
      shiftId,
      caregiverId,
      caregiverName,
      clientName,
      photoDataUrl: capturedUrl,
      capturedAtIso: nowIso,
      capturedAtWat: nowWat,
      captureMethod: "LIVE_CAMERA",
      challengeNonce,
      note: note.trim() || undefined,
    });
  };

  return (
    <div className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-[#263044]/75 backdrop-blur-sm overflow-y-auto">
      <div className="bg-white w-full max-w-lg rounded-2xl border border-[#E6EAF0] shadow-2xl overflow-hidden my-6">
        {/* Header */}
        <div className="bg-[#212E61] text-white p-5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
              <Camera size={20} />
            </div>
            <div className="min-w-0">
              <h3 className="text-base sm:text-lg font-bold truncate">
                Live Camera Proof: {activityLabel}
              </h3>
              <p className="text-xs text-[#A3C7CF] truncate">
                Client: {clientName} · WAT Timestamped
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[44px] min-h-[44px] rounded-xl hover:bg-white/10 flex items-center justify-center cursor-pointer shrink-0"
            aria-label="Close camera proof modal"
          >
            <X size={20} />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {/* Mandatory Anti-Fake-Upload Policy Notice */}
          <div className="p-3.5 rounded-xl bg-[#FEF3C7] border border-[#FDE68A] text-[#92400E] flex items-start gap-2.5">
            <ShieldCheck size={18} className="shrink-0 mt-0.5" />
            <p className="text-xs font-semibold leading-relaxed">
              Live Camera Only: Gallery and file uploads are disabled to verify real visit care.
            </p>
          </div>

          {rejectionNotice && (
            <div className="p-3.5 rounded-xl bg-[#FEE2E2] border border-[#FECACA] text-[#991B1B] flex items-start gap-2.5 text-xs font-semibold">
              <ShieldAlert size={18} className="shrink-0 mt-0.5" />
              <span>{rejectionNotice}</span>
            </div>
          )}

          {/* Captured Preview */}
          {capturedUrl ? (
            <div className="space-y-3">
              <div className="rounded-xl overflow-hidden border border-[#E6EAF0] bg-slate-900">
                <img
                  src={capturedUrl}
                  alt={`Live proof for ${activityLabel}`}
                  className="w-full max-h-72 object-cover"
                />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-[#065F46] bg-[#D1FAE5] border border-[#A7F3D0] px-3.5 py-2.5 rounded-xl tabular-nums">
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 size={15} />
                  Fresh Live Capture Verified
                </span>
                <span>{capturedWat}</span>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              {/* Keep video element mounted so streamRef attaches immediately without null ref */}
              <div
                className={
                  cameraState === "LIVE"
                    ? "relative rounded-xl overflow-hidden border border-[#E6EAF0] bg-slate-950 aspect-video flex items-center justify-center"
                    : "hidden"
                }
              >
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted
                  onLoadedMetadata={() => videoRef.current?.play().catch(() => {})}
                  className="w-full h-full object-cover"
                />
                <span className="absolute top-3 left-3 px-2.5 py-1 rounded-lg bg-[#212E61]/90 text-white text-xs font-semibold tabular-nums">
                  LIVE CAMERA · {formatWatTime(getWatNowMs(), false)}
                </span>
                <button
                  type="button"
                  onClick={handleSwitchCamera}
                  className="absolute top-3 right-3 px-2.5 py-1.5 rounded-lg bg-slate-900/75 hover:bg-slate-900 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <SwitchCamera size={14} />
                  <span>Switch</span>
                </button>
              </div>

              {cameraState === "LIVE" && (
                <div className="space-y-2.5">
                  {videoDevices.length > 1 && (
                    <div className="flex items-center gap-2">
                      <label
                        htmlFor="camera-device-select"
                        className="text-xs font-semibold text-[#667085] shrink-0"
                      >
                        Camera:
                      </label>
                      <select
                        id="camera-device-select"
                        value={selectedDeviceId}
                        onChange={(e) => {
                          const nextId = e.target.value;
                          setSelectedDeviceId(nextId);
                          startCamera(facingMode, nextId);
                        }}
                        className="flex-1 h-10 px-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-xs font-semibold text-[#263044]"
                      >
                        {videoDevices.map((dev, idx) => (
                          <option key={dev.deviceId} value={dev.deviceId}>
                            {dev.label || `Device Camera ${idx + 1}`}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  <Button
                    type="button"
                    onClick={handleSnapLiveFrame}
                    size="lg"
                    className="w-full gap-2"
                  >
                    <Camera size={18} />
                    Capture Live Photo Now
                  </Button>
                </div>
              )}

              {cameraState !== "LIVE" && (
                <div className="p-5 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] text-center space-y-4">
                  <Camera size={36} className="text-[#212E61] mx-auto" />
                  <div className="space-y-1.5">
                    <p className="text-sm font-bold text-[#263044]">
                      {cameraState === "INITIALIZING"
                        ? "Connecting to Device Camera..."
                        : "Live Camera Access Needed"}
                    </p>
                    {cameraError && (
                      <p className="text-xs text-[#991B1B] font-medium leading-relaxed">
                        {cameraError}
                      </p>
                    )}
                    <p className="text-xs text-[#667085]">
                      Gallery pickers and saved file uploads are disabled. Tap below to grant direct camera access.
                    </p>
                  </div>

                  <Button
                    type="button"
                    onClick={() => startCamera(facingMode, selectedDeviceId)}
                    className="w-full gap-2"
                  >
                    <Camera size={16} />
                    {cameraState === "INITIALIZING"
                      ? "Starting Camera..."
                      : "Allow & Open Live Camera"}
                  </Button>
                </div>
              )}
            </div>
          )}

          {/* Optional Proof Note */}
          <div>
            <label
              htmlFor="proof-note"
              className="block text-xs font-semibold text-[#667085] mb-1.5"
            >
              Brief Service Note (Optional)
            </label>
            <input
              id="proof-note"
              type="text"
              maxLength={140}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={`e.g., Completed ${activityLabel} safely with client comfort checked`}
              className="w-full h-11 px-3.5 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-sm text-[#263044] outline-none focus:border-[#212E61]"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#E6EAF0]">
            {capturedUrl ? (
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setCapturedUrl(null);
                  startCamera(facingMode, selectedDeviceId);
                }}
                className="gap-1.5"
              >
                <RefreshCw size={15} />
                Retake Photo
              </Button>
            ) : (
              <Button type="button" variant="outline" onClick={onClose}>
                Cancel
              </Button>
            )}

            <Button
              type="button"
              disabled={!capturedUrl}
              onClick={handleConfirmProof}
              className="gap-2"
            >
              <CheckCircle2 size={16} />
              Save Live Proof &amp; Log {activityLabel}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
