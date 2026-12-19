import React, { useRef, useState } from "react";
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
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const targetUid = user?.uid || auth.currentUser?.uid;
  const staffId =
    user?.staffId ||
    user?.staff_id ||
    (targetUid
      ? generateDeterministicStaffId(String(targetUid), String(user?.role || "CAREGIVER"), user?.isSuper === true)
      : "unassigned");

  const processAndUploadDataUrl = async (dataUrl: string) => {
    if (!targetUid) return;
    setUploading(true);
    setFeedback(null);

    try {
      const token = await auth.currentUser?.getIdToken();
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

      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || "Could not upload profile photo.");

      const newUrl = data.profilePhotoUrl;
      setPreviewUrl(newUrl);

      // Best-effort Firestore sync
      try {
        await updateDoc(doc(db, "users", targetUid), {
          profilePhotoUrl: newUrl,
          passportPhotoUrl: newUrl,
          photoUpdatedAt: data.photoUpdatedAt,
          photoApprovalStatus: data.photoApprovalStatus,
        });
      } catch {
        // non-blocking
      }

      setFeedback({
        type: "ok",
        text:
          data.photoApprovalStatus === "PENDING"
            ? "Photo uploaded! Pending RN / Coordinator approval before appearing on family dashboards."
            : "Photo uploaded & approved successfully!",
      });

      if (onPhotoUpdated) onPhotoUpdated(newUrl);
    } catch (err: any) {
      setFeedback({ type: "err", text: err?.message || "Failed to upload photo." });
    } finally {
      setUploading(false);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      setFeedback({ type: "err", text: "Image file exceeds 5MB limit." });
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement("canvas");
        const size = Math.min(img.width, img.height, 800);
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext("2d");
        if (!ctx) return;

        const offsetX = (img.width - size) / 2;
        const offsetY = (img.height - size) / 2;
        ctx.drawImage(img, offsetX, offsetY, size, size, 0, 0, size, size);
        const webpData = canvas.toDataURL("image/webp", 0.85);
        processAndUploadDataUrl(webpData);
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const startCamera = async () => {
    setIsCameraOpen(true);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user" } });
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.play();
      }
    } catch {
      setFeedback({ type: "err", text: "Unable to access device camera. Please use file picker." });
      setIsCameraOpen(false);
    }
  };

  const captureCameraPhoto = () => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas) return;

    const size = Math.min(video.videoWidth, video.videoHeight, 800);
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const offsetX = (video.videoWidth - size) / 2;
    const offsetY = (video.videoHeight - size) / 2;
    ctx.drawImage(video, offsetX, offsetY, size, size, 0, 0, size, size);
    const webpData = canvas.toDataURL("image/webp", 0.85);

    const stream = video.srcObject as MediaStream;
    stream?.getTracks().forEach((t) => t.stop());
    setIsCameraOpen(false);
    processAndUploadDataUrl(webpData);
  };

  const stopCamera = () => {
    if (videoRef.current?.srcObject) {
      const stream = videoRef.current.srcObject as MediaStream;
      stream.getTracks().forEach((t) => t.stop());
    }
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
            Square 1:1 format (max 5MB). Used on VACS Staff ID cards and Client oversight feeds.
          </p>

          <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 pt-2">
            <label className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-[#212E61] text-white text-xs font-semibold hover:bg-[#1A2550] cursor-pointer shadow-xs">
              <Upload size={14} />
              <span>{uploading ? "Compressing & Uploading..." : "Upload Photo"}</span>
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

      {/* Camera Modal */}
      {isCameraOpen && (
        <div className="fixed inset-0 bg-[#212E61]/80 backdrop-blur-xs z-[200] flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white rounded-3xl p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-[#212E61]">Capture Staff Headshot</h3>
              <button
                type="button"
                onClick={stopCamera}
                className="w-9 h-9 rounded-xl bg-slate-100 flex items-center justify-center text-slate-600 hover:bg-slate-200"
              >
                <X size={18} />
              </button>
            </div>

            <div className="relative aspect-square bg-slate-900 rounded-2xl overflow-hidden flex items-center justify-center">
              <video ref={videoRef} playsInline autoPlay muted className="w-full h-full object-cover" />
              <canvas ref={canvasRef} className="hidden" />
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
                Capture Snapshot
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
