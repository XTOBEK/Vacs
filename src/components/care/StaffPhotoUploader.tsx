import React, { useEffect, useRef, useState } from "react";
import { Camera, CheckCircle2, ShieldAlert, Upload, X } from "lucide-react";
import { Button } from "../ui/Button";
import { auth, db } from "../../lib/firebase";
import { doc, updateDoc } from "firebase/firestore";
import { cn } from "../../lib/utils";
import { generateDeterministicStaffId } from "../../lib/staffId";

interface StaffPhotoUploaderProps {
  user: any;
  onPhotoUpdated?: (newUrl: string) => void;
}

const MAX_PHOTO_PX = 500;
const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;

function drawSquareToJpeg(
  source: HTMLImageElement | HTMLVideoElement,
  sourceWidth: number,
  sourceHeight: number
): string {
  const canvas = document.createElement("canvas");
  const cropSize = Math.min(sourceWidth, sourceHeight);
  const outputSize = Math.min(cropSize, MAX_PHOTO_PX);
  canvas.width = outputSize;
  canvas.height = outputSize;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Could not prepare image. Please try another photo.");
  }

  const offsetX = (sourceWidth - cropSize) / 2;
  const offsetY = (sourceHeight - cropSize) / 2;
  ctx.drawImage(source, offsetX, offsetY, cropSize, cropSize, 0, 0, outputSize, outputSize);
  return canvas.toDataURL("image/jpeg", 0.82);
}

export default function StaffPhotoUploader({
  user,
  onPhotoUpdated,
}: StaffPhotoUploaderProps) {
  const [uploading, setUploading] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(
    user?.profilePhotoUrl || user?.passportPhotoUrl || null
  );
  const [isCameraOpen, setIsCameraOpen] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const targetUid = user?.uid || auth.currentUser?.uid;
  const staffId =
    user?.staffId ||
    user?.staff_id ||
    (targetUid
      ? generateDeterministicStaffId(
          String(targetUid),
          String(user?.role || "CAREGIVER"),
          user?.isSuper === true
        )
      : "unassigned");

  const stopCameraTracks = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  };

  useEffect(() => {
    if (!isCameraOpen || !streamRef.current || !videoRef.current) return;
    videoRef.current.srcObject = streamRef.current;
    videoRef.current.play().catch(() => {});
  }, [isCameraOpen]);

  useEffect(() => {
    return () => stopCameraTracks();
  }, []);

  const savePhotoToFirestore = async (
    photoUrl: string,
    photoUpdatedAt: string,
    photoApprovalStatus: string
  ) => {
    await updateDoc(doc(db, "users", targetUid), {
      profilePhotoUrl: photoUrl,
      passportPhotoUrl: photoUrl,
      photoUpdatedAt,
      photoApprovalStatus,
    });
  };

  const processAndUploadDataUrl = async (dataUrl: string) => {
    if (!targetUid) {
      setFeedback({ type: "err", text: "Please sign in again before adding a photo." });
      return;
    }
    setUploading(true);
    setFeedback(null);

    const nowIso = new Date().toISOString();
    const isAdminAutoApprove =
      String(user?.email || "").toLowerCase() === "princewill.iwuoha@gmail.com" ||
      user?.isSuper === true ||
      ["RN", "HR", "ADMIN", "HM", "HEAD_MASTER"].includes(String(user?.role || "").toUpperCase());
    const defaultApprovalStatus = isAdminAutoApprove ? "APPROVED" : "PENDING";

    let savedViaServer = false;
    let finalUrl = dataUrl;
    let finalApprovalStatus = defaultApprovalStatus;
    let finalUpdatedAt = nowIso;

    // 1. Try the Express server upload endpoint first when available
    try {
      const token = await auth.currentUser?.getIdToken().catch(() => null);
      const res = await fetch("/api/staff/profile-photo", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          uid: targetUid,
          staffId,
          photoDataUrl: dataUrl,
        }),
      });

      const contentType = (res.headers.get("content-type") || "").toLowerCase();
      if (contentType.includes("application/json")) {
        const data = await res.json().catch(() => ({}));
        if (res.ok && data?.profilePhotoUrl) {
          savedViaServer = true;
          finalUrl = String(data.profilePhotoUrl);
          finalApprovalStatus = String(data.photoApprovalStatus || defaultApprovalStatus);
          finalUpdatedAt = String(data.photoUpdatedAt || nowIso);
        } else if (res.status === 400 || res.status === 413) {
          throw new Error(data?.error || "Could not upload this photo. Please try a smaller image.");
        }
      }
      // If response is 404/HTML/plain-text (for example static hosting without server.ts),
      // silently fall through to direct Firestore save below.
    } catch (err: any) {
      if (
        err?.message &&
        (err.message.includes("smaller image") || err.message.includes("5MB"))
      ) {
        setFeedback({ type: "err", text: err.message });
        setUploading(false);
        return;
      }
      // Otherwise fall through to direct Firestore save
    }

    // 2. Save directly to Firestore (required when server upload is unavailable, and syncs live)
    try {
      let firestoreOk = false;
      try {
        await savePhotoToFirestore(finalUrl, finalUpdatedAt, finalApprovalStatus);
        firestoreOk = true;
      } catch (fsErr: any) {
        if (!savedViaServer) {
          throw new Error(
            fsErr?.code === "permission-denied"
              ? "You do not have permission to update this passport photo."
              : "Could not save your photo right now. Please check your connection and try again."
          );
        }
      }

      if (!savedViaServer && !firestoreOk) {
        throw new Error("Could not save your photo right now. Please try again.");
      }

      setPreviewUrl(finalUrl);
      setFeedback({
        type: "ok",
        text:
          finalApprovalStatus === "PENDING"
            ? "Photo saved! Waiting for RN or Coordinator approval before showing to families."
            : "Photo saved and approved!",
      });
      if (onPhotoUpdated) onPhotoUpdated(finalUrl);
    } catch (err: any) {
      setFeedback({
        type: "err",
        text: err?.message || "Could not save your photo right now. Please try again.",
      });
    } finally {
      setUploading(false);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (file.size > MAX_UPLOAD_BYTES) {
      setFeedback({ type: "err", text: "Photo is too large. Please choose an image under 5MB." });
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => {
      setFeedback({ type: "err", text: "Could not read this photo. Please try another file." });
    };
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => {
        setFeedback({ type: "err", text: "Could not open this image. Please try a JPG or PNG photo." });
      };
      img.onload = () => {
        try {
          const jpegData = drawSquareToJpeg(img, img.width, img.height);
          processAndUploadDataUrl(jpegData);
        } catch (err: any) {
          setFeedback({ type: "err", text: err?.message || "Could not prepare this photo." });
        }
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const startCamera = async () => {
    setFeedback(null);
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setFeedback({
        type: "err",
        text: "Camera is not available on this device. Please use Upload Photo instead.",
      });
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "user" },
      });
      streamRef.current = stream;
      setIsCameraOpen(true);
    } catch {
      setFeedback({
        type: "err",
        text: "Camera permission was blocked. Allow camera access or use Upload Photo.",
      });
      setIsCameraOpen(false);
    }
  };

  const captureCameraPhoto = () => {
    const video = videoRef.current;
    if (!video || video.videoWidth === 0 || video.videoHeight === 0) {
      setFeedback({
        type: "err",
        text: "Camera is still starting up. Wait a moment and tap Capture again.",
      });
      return;
    }

    try {
      const jpegData = drawSquareToJpeg(video, video.videoWidth, video.videoHeight);
      stopCameraTracks();
      setIsCameraOpen(false);
      processAndUploadDataUrl(jpegData);
    } catch (err: any) {
      setFeedback({ type: "err", text: err?.message || "Could not capture selfie." });
    }
  };

  const stopCamera = () => {
    stopCameraTracks();
    setIsCameraOpen(false);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row items-center gap-4 p-5 rounded-2xl bg-white border border-[#E6EAF0]">
        <div className="w-20 h-20 rounded-2xl bg-[#212E61] text-white flex items-center justify-center font-bold text-2xl overflow-hidden border border-[#CEA663]/40 shrink-0 shadow-md">
          {previewUrl ? (
            <img
              src={previewUrl}
              alt="Profile avatar"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          ) : (
            <span>{user?.fullName?.[0] || "V"}</span>
          )}
        </div>

        <div className="flex-1 text-center sm:text-left space-y-1 min-w-0">
          <p className="text-sm font-bold text-[#212E61]">Staff Profile Photo</p>
          <p className="text-xs text-[#667085]">
            Clear square headshot (max 5MB). Used on your VACS Staff ID card and client updates.
          </p>

          <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 pt-2">
            <label className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-[#212E61] text-white text-xs font-semibold hover:bg-[#1A2550] cursor-pointer shadow-xs">
              <Upload size={14} />
              <span>{uploading ? "Saving Photo..." : "Upload Photo"}</span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handleFileChange}
                disabled={uploading}
                className="hidden"
              />
            </label>

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={startCamera}
              disabled={uploading}
              className="gap-1.5 text-xs font-semibold"
            >
              <Camera size={14} />
              Take Selfie
            </Button>
          </div>
        </div>
      </div>

      {feedback && (
        <div
          className={cn(
            "p-3.5 rounded-xl border text-xs font-semibold flex items-center gap-2",
            feedback.type === "ok"
              ? "bg-[#D1FAE5] border-[#A7F3D0] text-[#065F46]"
              : "bg-[#FEE2E2] border-[#FECACA] text-[#991B1B]"
          )}
        >
          {feedback.type === "ok" ? <CheckCircle2 size={16} /> : <ShieldAlert size={16} />}
          <span>{feedback.text}</span>
        </div>
      )}

      {isCameraOpen && (
        <div className="fixed inset-0 bg-[#212E61]/80 backdrop-blur-xs z-[200] flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white rounded-3xl p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-[#212E61]">Take Passport Selfie</h3>
              <button
                type="button"
                onClick={stopCamera}
                aria-label="Close camera"
                className="w-9 h-9 rounded-xl bg-slate-100 flex items-center justify-center text-slate-600 hover:bg-slate-200 cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <div className="relative aspect-square bg-slate-900 rounded-2xl overflow-hidden flex items-center justify-center">
              <video ref={videoRef} playsInline autoPlay muted className="w-full h-full object-cover" />
            </div>

            <div className="flex gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={stopCamera}
                className="flex-1"
              >
                Cancel
              </Button>
              <Button
                type="button"
                onClick={captureCameraPhoto}
                className="flex-1 gap-2 bg-[#212E61] text-white"
              >
                <Camera size={16} />
                Capture Photo
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
