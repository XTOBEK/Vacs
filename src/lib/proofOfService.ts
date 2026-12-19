import { doc, setDoc } from "firebase/firestore";
import { db } from "./firebase";

export interface ProofOfServiceRecord {
  clientId: string;
  caregiverId: string;
  shiftDate: string;
  clockIn: string;
  clockOut: string;
  cameraProofUrl: string;
  status: "VERIFIED" | "PENDING";
}

export function formatTo12HourWat(value?: string | number | null): string {
  if (!value) return "";
  const raw = String(value).trim();
  if (!raw) return "";
  if (/^\d{1,2}:\d{2}(\s?[AP]M)$/i.test(raw)) {
    return raw.toUpperCase();
  }
  const parsed = Date.parse(raw);
  if (!Number.isNaN(parsed)) {
    return new Intl.DateTimeFormat("en-US", {
      timeZone: "Africa/Lagos",
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
    }).format(new Date(parsed));
  }
  return raw;
}

export function getWatDateKey(value?: string | number | null): string {
  const d = value ? new Date(value) : new Date();
  if (Number.isNaN(d.getTime())) return new Date().toISOString().slice(0, 10);
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Lagos",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(d);
}

/**
 * Projects a strictly sanitized, read-only Proof of Service record for HR.
 * Never includes care report narratives, notes, mood, appetite, or RN notes.
 */
export async function projectProofOfService(params: {
  id?: string;
  shiftId?: string;
  clientId: string;
  caregiverId: string;
  shiftDate?: string;
  clockIn: string;
  clockOut?: string;
  cameraProofUrl?: string;
  status?: "VERIFIED" | "PENDING";
  branchId?: string;
}): Promise<ProofOfServiceRecord | null> {
  const clientId = String(params.clientId || "").trim();
  const caregiverId = String(params.caregiverId || "").trim();
  if (!clientId || !caregiverId) return null;

  const shiftDate = params.shiftDate || getWatDateKey();
  const clockIn = formatTo12HourWat(params.clockIn) || formatTo12HourWat(new Date().toISOString());
  const clockOut = params.clockOut ? formatTo12HourWat(params.clockOut) : "";
  const cameraProofUrl = String(params.cameraProofUrl || "").trim();
  const safeCameraUrl =
    cameraProofUrl.startsWith("data:image/") || cameraProofUrl.startsWith("https://")
      ? cameraProofUrl
      : "";
  const status: "VERIFIED" | "PENDING" =
    params.status === "VERIFIED" || (Boolean(safeCameraUrl) && Boolean(clockIn))
      ? "VERIFIED"
      : "PENDING";

  const record: ProofOfServiceRecord = {
    clientId,
    caregiverId,
    shiftDate,
    clockIn,
    clockOut,
    cameraProofUrl: safeCameraUrl,
    status,
  };

  const docId = String(
    params.id || params.shiftId || `POS-${clientId}-${caregiverId}-${shiftDate}`
  )
    .replace(/[^a-zA-Z0-9_.-]/g, "_")
    .slice(0, 120);

  // Sync to Firestore `proof_of_service` with EXACTLY the 7 allowed keys
  try {
    await setDoc(doc(db, "proof_of_service", docId), record, { merge: true });
  } catch {
    // non-blocking
  }

  // Sync to backend SQLite mirror
  try {
    await fetch("/api/proof-of-service", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id: docId,
        shiftId: params.shiftId || "",
        branchId: params.branchId || "owerri",
        ...record,
      }),
    });
  } catch {
    // non-blocking
  }

  return record;
}
