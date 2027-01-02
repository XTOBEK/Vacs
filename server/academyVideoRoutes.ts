import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import express, { type Express, type Request, type Response } from "express";
import type Database from "better-sqlite3";
import {
  ACADEMY_VIDEO_MANIFEST,
  ACADEMY_VIDEO_SIGNED_URL_TTL_SECONDS,
  ACADEMY_VIDEO_WATCH_THRESHOLD_PCT,
  checkVideoAccess,
  convertSrtToVtt,
  countSrtCues,
  extractTranscriptFromSrt,
  formatLevelLessonLabel,
  getVideoManifestEntry,
  type AcademyVideoStatus,
} from "../src/lib/academyVideoManifest";

export interface VideoActorContext {
  uid: string;
  email: string;
  role: string;
  isSuper: boolean;
  fullName?: string;
}

export interface VideoFeeEntitlement {
  paidLevels: number[];
  fullTuitionPaid: boolean;
}

export interface RegisterAcademyVideoRoutesDeps {
  app: Express;
  db: Database.Database;
  adminDb?: any;
  adminStorageBucket?: () => any | null;
  resolveActor: (req: Request) => Promise<VideoActorContext | null>;
  getFeeEntitlement: (userId: string) => VideoFeeEntitlement;
  privateStagingRoot?: string;
  signingSecret?: string;
}

interface SignedStreamTokenPayload {
  uid: string;
  courseId: string;
  kind: "video" | "captions";
  expMs: number;
}

function isHmOrSuper(actor: VideoActorContext | null): boolean {
  if (!actor) return false;
  const r = String(actor.role || "").toUpperCase();
  return (
    Boolean(actor.isSuper) ||
    actor.email === "princewill.iwuoha@gmail.com" ||
    ["SUPERADMIN", "SUPER_ADMIN", "HM", "HEAD_MASTER"].includes(r)
  );
}

function signStreamToken(payload: SignedStreamTokenPayload, secret: string): string {
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = crypto.createHmac("sha256", secret).update(encoded).digest("base64url");
  return `${encoded}.${sig}`;
}

function verifyStreamToken(token: string, secret: string): SignedStreamTokenPayload | null {
  const parts = String(token || "").split(".");
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  if (!encoded || !sig) return null;
  const expected = crypto.createHmac("sha256", secret).update(encoded).digest("base64url");
  const bufA = Buffer.from(sig, "utf8");
  const bufB = Buffer.from(expected, "utf8");
  if (bufA.length !== bufB.length || !crypto.timingSafeEqual(bufA, bufB)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")) as SignedStreamTokenPayload;
    if (!parsed?.uid || !parsed?.courseId || !parsed?.expMs) return null;
    if (Date.now() > Number(parsed.expMs)) return null;
    return parsed;
  } catch {
    return null;
  }
}

function safeResolveStagingPath(rootDir: string, relativeStoragePath: string): string | null {
  const normalizedRoot = path.resolve(rootDir);
  const resolved = path.resolve(normalizedRoot, relativeStoragePath.replace(/^academy-videos\/?/, ""));
  if (!resolved.startsWith(normalizedRoot + path.sep)) return null;
  return resolved;
}

export function initAcademyVideoTables(db: Database.Database) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS academy_video_assets (
      course_id TEXT PRIMARY KEY,
      level INTEGER NOT NULL,
      lesson_number INTEGER NOT NULL,
      global_order INTEGER NOT NULL,
      title TEXT NOT NULL,
      video_file TEXT NOT NULL,
      captions_file TEXT NOT NULL,
      video_storage_path TEXT NOT NULL,
      captions_storage_path TEXT NOT NULL,
      duration_mins INTEGER NOT NULL DEFAULT 15,
      status TEXT NOT NULL DEFAULT 'missing',
      storage_destination TEXT,
      has_captions INTEGER NOT NULL DEFAULT 0,
      file_size_bytes INTEGER NOT NULL DEFAULT 0,
      captions_size_bytes INTEGER NOT NULL DEFAULT 0,
      mime_type TEXT,
      transcript TEXT,
      uploaded_by TEXT,
      uploaded_at_iso TEXT,
      approved_by TEXT,
      approved_at_iso TEXT,
      updated_at_iso TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS academy_video_signed_url_audit (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      user_email TEXT,
      user_role TEXT NOT NULL,
      course_id TEXT NOT NULL,
      level INTEGER NOT NULL,
      lesson_number INTEGER NOT NULL,
      storage_path TEXT NOT NULL,
      expires_at_iso TEXT,
      issued_at_iso TEXT NOT NULL,
      access_result TEXT NOT NULL,
      reason TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS academy_video_progress (
      user_id TEXT NOT NULL,
      course_id TEXT NOT NULL,
      started_at_iso TEXT,
      last_position_sec REAL NOT NULL DEFAULT 0,
      max_position_sec REAL NOT NULL DEFAULT 0,
      duration_sec REAL NOT NULL DEFAULT 0,
      watch_pct REAL NOT NULL DEFAULT 0,
      completed INTEGER NOT NULL DEFAULT 0,
      completed_at_iso TEXT,
      quiz_passed_after_video INTEGER NOT NULL DEFAULT 0,
      updated_at_iso TEXT NOT NULL,
      PRIMARY KEY (user_id, course_id)
    );
  `);

  const nowIso = new Date().toISOString();
  const insertStmt = db.prepare(`
    INSERT OR IGNORE INTO academy_video_assets (
      course_id, level, lesson_number, global_order, title,
      video_file, captions_file, video_storage_path, captions_storage_path,
      duration_mins, status, updated_at_iso
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'missing', ?)
  `);
  const syncMetaStmt = db.prepare(`
    UPDATE academy_video_assets
    SET level = ?, lesson_number = ?, global_order = ?, title = ?,
        video_file = ?, captions_file = ?, video_storage_path = ?, captions_storage_path = ?,
        duration_mins = ?
    WHERE course_id = ?
  `);

  const seedTx = db.transaction(() => {
    for (const item of ACADEMY_VIDEO_MANIFEST) {
      insertStmt.run(
        item.courseId,
        item.level,
        item.lesson,
        item.globalOrder,
        item.title,
        item.videoFile,
        item.captionsFile,
        item.storagePath,
        item.captionsStoragePath,
        item.durationMins,
        nowIso
      );
      syncMetaStmt.run(
        item.level,
        item.lesson,
        item.globalOrder,
        item.title,
        item.videoFile,
        item.captionsFile,
        item.storagePath,
        item.captionsStoragePath,
        item.durationMins,
        item.courseId
      );
    }
  });
  seedTx();
}

function recordSignedUrlAudit(
  db: Database.Database,
  params: {
    actor: VideoActorContext;
    courseId: string;
    level: number;
    lessonNumber: number;
    storagePath: string;
    expiresAtIso: string | null;
    accessResult: "ISSUED" | "DENIED_UNPAID" | "DENIED_ROLE" | "DENIED_NOT_APPROVED" | "DENIED_MISSING";
    reason: string;
  }
) {
  const id = `VURL-${Date.now()}-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;
  db.prepare(`
    INSERT INTO academy_video_signed_url_audit (
      id, user_id, user_email, user_role, course_id, level, lesson_number,
      storage_path, expires_at_iso, issued_at_iso, access_result, reason
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    params.actor.uid,
    params.actor.email || "",
    params.actor.role || "UNKNOWN",
    params.courseId,
    params.level,
    params.lessonNumber,
    params.storagePath,
    params.expiresAtIso,
    new Date().toISOString(),
    params.accessResult,
    params.reason
  );
}

function mapAssetRow(row: any) {
  return {
    courseId: String(row.course_id),
    level: Number(row.level) as 1 | 2 | 3 | 4,
    lessonNumber: Number(row.lesson_number),
    globalOrder: Number(row.global_order),
    displayLabel: formatLevelLessonLabel(Number(row.level), Number(row.lesson_number)),
    title: String(row.title),
    videoFile: String(row.video_file),
    captionsFile: String(row.captions_file),
    videoStoragePath: String(row.video_storage_path),
    captionsStoragePath: String(row.captions_storage_path),
    durationMins: Number(row.duration_mins || 15),
    videoStatus: (String(row.status || "missing") as AcademyVideoStatus),
    storageDestination: row.storage_destination || null,
    hasCaptions: Boolean(row.has_captions),
    fileSizeBytes: Number(row.file_size_bytes || 0),
    captionsSizeBytes: Number(row.captions_size_bytes || 0),
    transcript: row.transcript || "",
    uploadedBy: row.uploaded_by || null,
    uploadedAtIso: row.uploaded_at_iso || null,
    approvedBy: row.approved_by || null,
    approvedAtIso: row.approved_at_iso || null,
    updatedAtIso: String(row.updated_at_iso),
  };
}

export function registerAcademyVideoRoutes({
  app,
  db,
  adminDb,
  adminStorageBucket,
  resolveActor,
  getFeeEntitlement,
  privateStagingRoot = path.join(process.cwd(), ".private-academy-videos"),
  signingSecret = process.env.ACADEMY_VIDEO_SIGNING_SECRET ||
    crypto.createHash("sha256").update(`vacs-video-signing-${process.env.FIREBASE_PROJECT_ID || "gen-lang-client-0959347471"}`).digest("hex"),
}: RegisterAcademyVideoRoutesDeps) {
  initAcademyVideoTables(db);

  const syncAssetMetadataToFirestore = (asset: ReturnType<typeof mapAssetRow>) => {
    if (!adminDb) return;
    try {
      void adminDb
        .collection("academy_video_assets")
        .doc(asset.courseId)
        .set(asset, { merge: true })
        .catch(() => {});
    } catch {
      // non-blocking sync
    }
  };

  // Authenticated catalog (metadata + caller's own watch progress; NO public download URLs)
  app.get("/api/academy/videos/catalog", async (req: Request, res: Response) => {
    const actor = await resolveActor(req);
    if (!actor) return res.status(401).json({ error: "Please sign in to view lesson videos." });

    const assetRows = db
      .prepare("SELECT * FROM academy_video_assets ORDER BY global_order ASC")
      .all() as any[];
    const progressRows = db
      .prepare("SELECT * FROM academy_video_progress WHERE user_id = ?")
      .all(actor.uid) as any[];
    const progressMap = new Map<string, any>();
    for (const p of progressRows) progressMap.set(String(p.course_id), p);

    const entitlement = getFeeEntitlement(actor.uid);
    const items = assetRows.map((row) => {
      const asset = mapAssetRow(row);
      const access = checkVideoAccess({
        role: actor.role,
        isSuper: actor.isSuper,
        level: asset.level,
        paidLevels: entitlement.paidLevels,
        fullTuitionPaid: entitlement.fullTuitionPaid,
        videoStatus: asset.videoStatus,
      });
      const prog = progressMap.get(asset.courseId);
      return {
        ...asset,
        canWatch: access.allowed,
        accessCode: access.code,
        accessReason: access.reason,
        progress: prog
          ? {
              startedAtIso: prog.started_at_iso || null,
              lastPositionSec: Number(prog.last_position_sec || 0),
              maxPositionSec: Number(prog.max_position_sec || 0),
              durationSec: Number(prog.duration_sec || 0),
              watchPct: Number(prog.watch_pct || 0),
              completed: Boolean(prog.completed),
              completedAtIso: prog.completed_at_iso || null,
              quizPassedAfterVideo: Boolean(prog.quiz_passed_after_video),
            }
          : null,
      };
    });

    const summary = {
      total: items.length,
      missingCount: items.filter((i) => i.videoStatus === "missing").length,
      uploadedCount: items.filter((i) => i.videoStatus === "uploaded").length,
      approvedCount: items.filter((i) => i.videoStatus === "approved").length,
      captionsReadyCount: items.filter((i) => i.hasCaptions).length,
      watchThresholdPct: ACADEMY_VIDEO_WATCH_THRESHOLD_PCT,
    };
    return res.json({ summary, videos: items });
  });

  // Short-lived signed URL generator (strict fee-status + RBAC check + mandatory audit row)
  app.post("/api/academy/videos/:courseId/signed-url", async (req: Request, res: Response) => {
    const actor = await resolveActor(req);
    if (!actor) return res.status(401).json({ error: "Authentication required." });

    const courseId = String(req.params.courseId || "").trim();
    const manifest = getVideoManifestEntry(courseId);
    if (!manifest) return res.status(404).json({ error: "Lesson video not found in manifest." });

    const row = db.prepare("SELECT * FROM academy_video_assets WHERE course_id = ?").get(courseId) as any;
    const asset = row ? mapAssetRow(row) : null;
    const status: AcademyVideoStatus = asset?.videoStatus || "missing";

    const entitlement = getFeeEntitlement(actor.uid);
    const access = checkVideoAccess({
      role: actor.role,
      isSuper: actor.isSuper,
      level: manifest.level,
      paidLevels: entitlement.paidLevels,
      fullTuitionPaid: entitlement.fullTuitionPaid,
      videoStatus: status,
    });

    if (!access.allowed) {
      const resultMap: Record<string, "DENIED_UNPAID" | "DENIED_ROLE" | "DENIED_NOT_APPROVED" | "DENIED_MISSING"> = {
        LEVEL_UNPAID: "DENIED_UNPAID",
        FORBIDDEN_ROLE: "DENIED_ROLE",
        VIDEO_NOT_APPROVED: "DENIED_NOT_APPROVED",
        VIDEO_MISSING: "DENIED_MISSING",
      };
      recordSignedUrlAudit(db, {
        actor,
        courseId,
        level: manifest.level,
        lessonNumber: manifest.lesson,
        storagePath: manifest.storagePath,
        expiresAtIso: null,
        accessResult: resultMap[access.code] || "DENIED_ROLE",
        reason: access.reason,
      });
      return res.status(access.code === "VIDEO_MISSING" ? 404 : 403).json({
        error: access.code,
        message: access.reason,
      });
    }

    const expMs = Date.now() + ACADEMY_VIDEO_SIGNED_URL_TTL_SECONDS * 1000;
    const expiresAtIso = new Date(expMs).toISOString();

    let videoUrl: string | null = null;
    let captionsUrl: string | null = null;
    let deliveryMode: "FIREBASE_SIGNED_URL" | "LOCAL_SIGNED_STREAM" = "LOCAL_SIGNED_STREAM";

    // Attempt native Firebase Storage v4 signed URL first
    const bucket = adminStorageBucket?.() || null;
    if (bucket && asset?.storageDestination === "FIREBASE_STORAGE") {
      try {
        const videoFile = bucket.file(manifest.storagePath);
        const [exists] = await videoFile.exists();
        if (exists) {
          const [signedVideoUrl] = await videoFile.getSignedUrl({
            version: "v4",
            action: "read",
            expires: expMs,
          });
          videoUrl = signedVideoUrl;
          deliveryMode = "FIREBASE_SIGNED_URL";
          if (asset.hasCaptions) {
            const capFile = bucket.file(manifest.captionsStoragePath);
            const [capExists] = await capFile.exists();
            if (capExists) {
              const capToken = signStreamToken({ uid: actor.uid, courseId, kind: "captions", expMs }, signingSecret);
              captionsUrl = `/api/academy/videos/stream/${encodeURIComponent(capToken)}`;
            }
          }
        }
      } catch {
        // fall through to private local staging signed stream if available
      }
    }

    if (!videoUrl) {
      const stagedVideo = safeResolveStagingPath(privateStagingRoot, manifest.storagePath);
      if (stagedVideo && fs.existsSync(stagedVideo)) {
        const vidToken = signStreamToken({ uid: actor.uid, courseId, kind: "video", expMs }, signingSecret);
        videoUrl = `/api/academy/videos/stream/${encodeURIComponent(vidToken)}`;
        deliveryMode = "LOCAL_SIGNED_STREAM";
      }
      const stagedCaptions = safeResolveStagingPath(privateStagingRoot, manifest.captionsStoragePath);
      if (stagedCaptions && fs.existsSync(stagedCaptions)) {
        const capToken = signStreamToken({ uid: actor.uid, courseId, kind: "captions", expMs }, signingSecret);
        captionsUrl = `/api/academy/videos/stream/${encodeURIComponent(capToken)}`;
      }
    }

    if (!videoUrl) {
      recordSignedUrlAudit(db, {
        actor,
        courseId,
        level: manifest.level,
        lessonNumber: manifest.lesson,
        storagePath: manifest.storagePath,
        expiresAtIso: null,
        accessResult: "DENIED_MISSING",
        reason: "Video file is marked uploaded/approved but missing in private storage.",
      });
      return res.status(404).json({
        error: "VIDEO_MISSING",
        message: "Video file is not yet available in private storage.",
      });
    }

    recordSignedUrlAudit(db, {
      actor,
      courseId,
      level: manifest.level,
      lessonNumber: manifest.lesson,
      storagePath: manifest.storagePath,
      expiresAtIso,
      accessResult: "ISSUED",
      reason: `${deliveryMode} issued (${ACADEMY_VIDEO_SIGNED_URL_TTL_SECONDS}s TTL).`,
    });

    const watermarkLabel = `${actor.fullName || actor.email || actor.uid} • ${actor.uid.slice(0, 10)}`;
    return res.json({
      courseId,
      displayLabel: formatLevelLessonLabel(manifest.level, manifest.lesson),
      videoUrl,
      captionsUrl,
      hasCaptions: Boolean(captionsUrl),
      captionsFile: manifest.captionsFile,
      durationMins: Number(asset?.durationMins || manifest.durationMins || 15),
      transcript: asset?.transcript || "",
      deliveryMode,
      expiresAtIso,
      ttlSeconds: ACADEMY_VIDEO_SIGNED_URL_TTL_SECONDS,
      watermarkLabel,
      watermark: {
        learnerId: actor.uid,
        label: watermarkLabel,
      },
    });
  });

  // Short-lived HMAC-verified stream endpoint for private staged video & SRT->VTT captions
  app.get("/api/academy/videos/stream/:token", async (req: Request, res: Response) => {
    const token = String(req.params.token || "").trim();
    const payload = verifyStreamToken(token, signingSecret);
    if (!payload) {
      return res.status(403).json({ error: "INVALID_OR_EXPIRED_TOKEN", message: "Video link expired. Reload lesson to continue." });
    }
    const manifest = getVideoManifestEntry(payload.courseId);
    if (!manifest) return res.status(404).json({ error: "Lesson not found." });

    res.setHeader("Cache-Control", "private, no-store, max-age=0");
    res.setHeader("X-Content-Type-Options", "nosniff");

    if (payload.kind === "captions") {
      const stagedCap = safeResolveStagingPath(privateStagingRoot, manifest.captionsStoragePath);
      if (stagedCap && fs.existsSync(stagedCap)) {
        const raw = fs.readFileSync(stagedCap, "utf8");
        res.setHeader("Content-Type", "text/vtt; charset=utf-8");
        return res.send(convertSrtToVtt(raw));
      }
      const bucket = adminStorageBucket?.() || null;
      if (bucket) {
        try {
          const [buf] = await bucket.file(manifest.captionsStoragePath).download();
          res.setHeader("Content-Type", "text/vtt; charset=utf-8");
          return res.send(convertSrtToVtt(buf.toString("utf8")));
        } catch {
          // missing
        }
      }
      return res.status(404).send("WEBVTT\n\n");
    }

    const stagedVideo = safeResolveStagingPath(privateStagingRoot, manifest.storagePath);
    if (!stagedVideo || !fs.existsSync(stagedVideo)) {
      return res.status(404).json({ error: "VIDEO_NOT_FOUND" });
    }

    const stat = fs.statSync(stagedVideo);
    const total = stat.size;
    const range = req.headers.range;
    if (range) {
      const parts = range.replace(/bytes=/, "").split("-");
      const start = Math.max(0, parseInt(parts[0], 10) || 0);
      const end = parts[1] ? Math.min(total - 1, parseInt(parts[1], 10)) : total - 1;
      if (start >= total || start > end) {
        res.status(416).setHeader("Content-Range", `bytes */${total}`);
        return res.end();
      }
      res.writeHead(206, {
        "Content-Range": `bytes ${start}-${end}/${total}`,
        "Accept-Ranges": "bytes",
        "Content-Length": end - start + 1,
        "Content-Type": "video/mp4",
      });
      fs.createReadStream(stagedVideo, { start, end }).pipe(res);
      return;
    }

    res.writeHead(200, {
      "Content-Length": total,
      "Content-Type": "video/mp4",
      "Accept-Ranges": "bytes",
    });
    fs.createReadStream(stagedVideo).pipe(res);
  });

  // Watch progress tracking (supports resume, drop-off, watch threshold completion, quiz-after-video flag)
  app.post("/api/academy/videos/:courseId/progress", async (req: Request, res: Response) => {
    const actor = await resolveActor(req);
    if (!actor) return res.status(401).json({ error: "Authentication required." });
    const courseId = String(req.params.courseId || "").trim();
    const manifest = getVideoManifestEntry(courseId);
    if (!manifest) return res.status(404).json({ error: "Lesson not found." });

    const b = req.body || {};
    const prev = db
      .prepare("SELECT * FROM academy_video_progress WHERE user_id = ? AND course_id = ?")
      .get(actor.uid, courseId) as any;

    const durationSec = Math.max(0, Number(b.durationSec ?? prev?.duration_sec ?? manifest.durationMins * 60));
    const lastPositionSec = Math.max(0, Math.min(durationSec || 86400, Number(b.lastPositionSec ?? b.positionSec ?? prev?.last_position_sec ?? 0)));
    const maxPositionSec = Math.max(Number(prev?.max_position_sec || 0), lastPositionSec);
    const computedPct = durationSec > 0 ? Math.min(100, Math.round((maxPositionSec / durationSec) * 100)) : 0;
    const watchPct = Math.max(Number(prev?.watch_pct || 0), computedPct, Math.min(100, Math.max(0, Number(b.watchPct || 0))));
    const completed = Boolean(prev?.completed) || watchPct >= ACADEMY_VIDEO_WATCH_THRESHOLD_PCT;
    const quizPassedAfterVideo = Boolean(prev?.quiz_passed_after_video) || Boolean(b.quizPassedAfterVideo);
    const nowIso = new Date().toISOString();
    const startedAtIso = prev?.started_at_iso || nowIso;
    const completedAtIso = prev?.completed_at_iso || (completed ? nowIso : null);

    db.prepare(`
      INSERT INTO academy_video_progress (
        user_id, course_id, started_at_iso, last_position_sec, max_position_sec,
        duration_sec, watch_pct, completed, completed_at_iso, quiz_passed_after_video, updated_at_iso
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(user_id, course_id) DO UPDATE SET
        last_position_sec = excluded.last_position_sec,
        max_position_sec = excluded.max_position_sec,
        duration_sec = excluded.duration_sec,
        watch_pct = excluded.watch_pct,
        completed = excluded.completed,
        completed_at_iso = excluded.completed_at_iso,
        quiz_passed_after_video = excluded.quiz_passed_after_video,
        updated_at_iso = excluded.updated_at_iso
    `).run(
      actor.uid,
      courseId,
      startedAtIso,
      lastPositionSec,
      maxPositionSec,
      durationSec,
      watchPct,
      completed ? 1 : 0,
      completedAtIso,
      quizPassedAfterVideo ? 1 : 0,
      nowIso
    );

    if (adminDb) {
      try {
        void adminDb
          .collection("academy_video_progress")
          .doc(`${actor.uid}_${courseId}`)
          .set(
            {
              userId: actor.uid,
              courseId,
              startedAtIso,
              lastPositionSec,
              maxPositionSec,
              durationSec,
              watchPct,
              completed,
              completedAtIso,
              quizPassedAfterVideo,
              updatedAtIso: nowIso,
            },
            { merge: true }
          )
          .catch(() => {});
      } catch {
        // non-blocking
      }
    }

    return res.json({
      success: true,
      progress: {
        courseId,
        lastPositionSec,
        maxPositionSec,
        durationSec,
        watchPct,
        completed,
        thresholdPct: ACADEMY_VIDEO_WATCH_THRESHOLD_PCT,
        quizPassedAfterVideo,
      },
    });
  });

  // HM / Super Admin ONLY: Phone-friendly raw binary upload for MP4 or SRT captions
  app.post(
    "/api/academy/videos/:courseId/upload",
    express.raw({ type: ["video/mp4", "text/plain", "application/x-subrip", "application/octet-stream", "text/vtt"], limit: "150mb" }),
    async (req: Request, res: Response) => {
      const actor = await resolveActor(req);
      if (!actor) return res.status(401).json({ error: "Authentication required." });
      if (!isHmOrSuper(actor)) {
        return res.status(403).json({
          error: "FORBIDDEN",
          message: "Only Head Master (HM) or Super Admin can upload or replace lesson videos.",
        });
      }

      const courseId = String(req.params.courseId || "").trim();
      const manifest = getVideoManifestEntry(courseId);
      if (!manifest) return res.status(404).json({ error: "Unknown lesson courseId." });

      const kind = String(req.query.kind || "video").toLowerCase() === "captions" ? "captions" : "video";
      const fileBuf = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
      if (fileBuf.length === 0) {
        return res.status(400).json({ error: "Empty file payload. Please select a valid .mp4 or .srt file." });
      }

      const targetPath = kind === "captions" ? manifest.captionsStoragePath : manifest.storagePath;
      const contentType = kind === "captions" ? "text/plain; charset=utf-8" : "video/mp4";
      let storageDestination: "FIREBASE_STORAGE" | "LOCAL_PRIVATE_STAGING" = "LOCAL_PRIVATE_STAGING";

      const bucket = adminStorageBucket?.() || null;
      if (bucket) {
        try {
          await bucket.file(targetPath).save(fileBuf, {
            resumable: false,
            contentType,
            metadata: {
              cacheControl: "private, max-age=0",
              customMetadata: {
                courseId,
                level: String(manifest.level),
                lesson: String(manifest.lesson),
                uploadedBy: actor.uid,
              },
            },
          });
          storageDestination = "FIREBASE_STORAGE";
        } catch {
          storageDestination = "LOCAL_PRIVATE_STAGING";
        }
      }

      if (storageDestination === "LOCAL_PRIVATE_STAGING") {
        const dest = safeResolveStagingPath(privateStagingRoot, targetPath);
        if (!dest) return res.status(400).json({ error: "Invalid storage path." });
        fs.mkdirSync(path.dirname(dest), { recursive: true });
        fs.writeFileSync(dest, fileBuf);
      }

      const nowIso = new Date().toISOString();
      if (kind === "captions") {
        const text = fileBuf.toString("utf8").replace(/^\uFEFF/, "");
        const extracted = extractTranscriptFromSrt(text);
        const existingRow = db.prepare("SELECT transcript FROM academy_video_assets WHERE course_id = ?").get(courseId) as any;
        const nextTranscript = extracted && !String(existingRow?.transcript || "").trim() ? extracted : String(existingRow?.transcript || "");
        db.prepare(`
          UPDATE academy_video_assets
          SET has_captions = 1, captions_size_bytes = ?, transcript = ?, updated_at_iso = ?
          WHERE course_id = ?
        `).run(fileBuf.length, nextTranscript, nowIso, courseId);
      } else {
        db.prepare(`
          UPDATE academy_video_assets
          SET status = 'uploaded', storage_destination = ?, file_size_bytes = ?,
              mime_type = 'video/mp4', uploaded_by = ?, uploaded_at_iso = ?, updated_at_iso = ?
          WHERE course_id = ?
        `).run(storageDestination, fileBuf.length, actor.email || actor.uid, nowIso, nowIso, courseId);
      }

      const saved = mapAssetRow(db.prepare("SELECT * FROM academy_video_assets WHERE course_id = ?").get(courseId));
      syncAssetMetadataToFirestore(saved);
      return res.json({
        success: true,
        kind,
        storageDestination,
        storagePath: targetPath,
        asset: saved,
        note:
          storageDestination === "FIREBASE_STORAGE"
            ? "Uploaded privately to Firebase Storage. Preview and approve to publish to paid students."
            : "Saved to private server staging (Firebase Storage Admin IAM not active in this environment). Preview and approve when ready.",
      });
    }
  );

  // HM / Super Admin ONLY: Approve/publish, mark uploaded (after Firebase Console upload), update transcript/duration
  app.patch("/api/academy/videos/:courseId/status", async (req: Request, res: Response) => {
    const actor = await resolveActor(req);
    if (!actor) return res.status(401).json({ error: "Authentication required." });
    if (!isHmOrSuper(actor)) {
      return res.status(403).json({
        error: "FORBIDDEN",
        message: "Only Head Master (HM) or Super Admin can approve or update lesson video metadata.",
      });
    }

    const courseId = String(req.params.courseId || "").trim();
    const row = db.prepare("SELECT * FROM academy_video_assets WHERE course_id = ?").get(courseId) as any;
    if (!row) return res.status(404).json({ error: "Lesson video record not found." });

    const b = req.body || {};
    const nextStatus = ["missing", "uploaded", "approved"].includes(String(b.status || ""))
      ? (String(b.status) as AcademyVideoStatus)
      : (row.status as AcademyVideoStatus);
    const nextDuration = b.durationMins !== undefined ? Math.max(1, Math.min(180, Number(b.durationMins))) : Number(row.duration_mins);
    const nextTranscript = b.transcript !== undefined ? String(b.transcript).slice(0, 20000) : (row.transcript || "");
    const nextStorageDest = b.storageDestination !== undefined ? String(b.storageDestination) : row.storage_destination;
    const nextHasCaptions = b.hasCaptions !== undefined ? (b.hasCaptions ? 1 : 0) : row.has_captions;
    const nowIso = new Date().toISOString();

    db.prepare(`
      UPDATE academy_video_assets
      SET status = ?, duration_mins = ?, transcript = ?, storage_destination = ?,
          has_captions = ?, approved_by = ?, approved_at_iso = ?, updated_at_iso = ?
      WHERE course_id = ?
    `).run(
      nextStatus,
      nextDuration,
      nextTranscript,
      nextStorageDest,
      nextHasCaptions,
      nextStatus === "approved" ? actor.email || actor.uid : row.approved_by,
      nextStatus === "approved" ? nowIso : row.approved_at_iso,
      nowIso,
      courseId
    );

    const saved = mapAssetRow(db.prepare("SELECT * FROM academy_video_assets WHERE course_id = ?").get(courseId));
    syncAssetMetadataToFirestore(saved);
    return res.json({ success: true, asset: saved });
  });

  // HM / Super Admin ONLY: Read existing SRT/VTT caption text for inline editing under the lesson card
  app.get("/api/academy/videos/:courseId/captions", async (req: Request, res: Response) => {
    const actor = await resolveActor(req);
    if (!actor) return res.status(401).json({ error: "Authentication required." });
    if (!isHmOrSuper(actor)) {
      return res.status(403).json({
        error: "FORBIDDEN",
        message: "Only Head Master (HM) or Super Admin can view or edit lesson caption files.",
      });
    }

    const courseId = String(req.params.courseId || "").trim();
    const manifest = getVideoManifestEntry(courseId);
    if (!manifest) return res.status(404).json({ error: "Lesson video not found in manifest." });

    let content = "";
    const stagedCap = safeResolveStagingPath(privateStagingRoot, manifest.captionsStoragePath);
    if (stagedCap && fs.existsSync(stagedCap)) {
      content = fs.readFileSync(stagedCap, "utf8");
    } else {
      const bucket = adminStorageBucket?.() || null;
      if (bucket) {
        try {
          const [buf] = await bucket.file(manifest.captionsStoragePath).download();
          content = buf.toString("utf8");
        } catch {
          // not found
        }
      }
    }

    return res.json({
      courseId,
      captionsFile: manifest.captionsFile,
      captionsStoragePath: manifest.captionsStoragePath,
      exists: content.trim().length > 0,
      cueCount: countSrtCues(content),
      content,
    });
  });

  // HM / Super Admin ONLY: Save pasted or edited SRT/VTT captions directly without needing file attachment
  app.put("/api/academy/videos/:courseId/captions", async (req: Request, res: Response) => {
    const actor = await resolveActor(req);
    if (!actor) return res.status(401).json({ error: "Authentication required." });
    if (!isHmOrSuper(actor)) {
      return res.status(403).json({
        error: "FORBIDDEN",
        message: "Only Head Master (HM) or Super Admin can save lesson captions.",
      });
    }

    const courseId = String(req.params.courseId || "").trim();
    const manifest = getVideoManifestEntry(courseId);
    if (!manifest) return res.status(404).json({ error: "Lesson video not found in manifest." });

    const rawContent = String(req.body?.content || "").replace(/^\uFEFF/, "").replace(/\r\n/g, "\n").trim();
    if (!rawContent) {
      return res.status(400).json({
        error: "EMPTY_CAPTIONS",
        message: "Please paste SRT caption text before saving.",
      });
    }
    if (rawContent.length > 500_000) {
      return res.status(400).json({
        error: "CAPTIONS_TOO_LARGE",
        message: "Caption text is too large (max 500 KB).",
      });
    }

    const cueCount = countSrtCues(rawContent);
    if (cueCount === 0) {
      return res.status(400).json({
        error: "INVALID_SRT_FORMAT",
        message: "No SRT timestamps found. Include lines like 00:00:01,000 --> 00:00:05,000.",
      });
    }

    const fileBuf = Buffer.from(rawContent + "\n", "utf8");
    let storageDestination: "FIREBASE_STORAGE" | "LOCAL_PRIVATE_STAGING" = "LOCAL_PRIVATE_STAGING";
    const bucket = adminStorageBucket?.() || null;
    if (bucket) {
      try {
        await bucket.file(manifest.captionsStoragePath).save(fileBuf, {
          resumable: false,
          contentType: "text/plain; charset=utf-8",
          metadata: {
            cacheControl: "private, max-age=0",
            customMetadata: {
              courseId,
              level: String(manifest.level),
              lesson: String(manifest.lesson),
              uploadedBy: actor.uid,
            },
          },
        });
        storageDestination = "FIREBASE_STORAGE";
      } catch {
        storageDestination = "LOCAL_PRIVATE_STAGING";
      }
    }

    // Always stage locally when Firebase Storage Admin IAM is unavailable (or as fallback)
    if (storageDestination === "LOCAL_PRIVATE_STAGING") {
      const dest = safeResolveStagingPath(privateStagingRoot, manifest.captionsStoragePath);
      if (!dest) return res.status(400).json({ error: "Invalid captions path." });
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      fs.writeFileSync(dest, fileBuf);
    }

    const autoSyncTranscript = req.body?.autoSyncTranscript !== false;
    const existingRow = db.prepare("SELECT transcript FROM academy_video_assets WHERE course_id = ?").get(courseId) as any;
    const extracted = extractTranscriptFromSrt(rawContent);
    const nextTranscript = autoSyncTranscript && extracted ? extracted : String(existingRow?.transcript || "");
    const nowIso = new Date().toISOString();

    db.prepare(`
      UPDATE academy_video_assets
      SET has_captions = 1, captions_size_bytes = ?, transcript = ?, updated_at_iso = ?
      WHERE course_id = ?
    `).run(fileBuf.length, nextTranscript, nowIso, courseId);

    const saved = mapAssetRow(db.prepare("SELECT * FROM academy_video_assets WHERE course_id = ?").get(courseId));
    syncAssetMetadataToFirestore(saved);
    return res.json({
      success: true,
      cueCount,
      captionsFile: manifest.captionsFile,
      storageDestination,
      asset: saved,
      note: `Saved ${cueCount} caption line${cueCount === 1 ? "" : "s"} to ${manifest.captionsFile} and updated the lesson transcript.`,
    });
  });

  // HM / Super Admin ONLY: Remove a lesson's saved SRT captions
  app.delete("/api/academy/videos/:courseId/captions", async (req: Request, res: Response) => {
    const actor = await resolveActor(req);
    if (!actor) return res.status(401).json({ error: "Authentication required." });
    if (!isHmOrSuper(actor)) {
      return res.status(403).json({
        error: "FORBIDDEN",
        message: "Only Head Master (HM) or Super Admin can remove lesson captions.",
      });
    }

    const courseId = String(req.params.courseId || "").trim();
    const manifest = getVideoManifestEntry(courseId);
    if (!manifest) return res.status(404).json({ error: "Lesson video not found in manifest." });

    const stagedCap = safeResolveStagingPath(privateStagingRoot, manifest.captionsStoragePath);
    if (stagedCap && fs.existsSync(stagedCap)) {
      fs.unlinkSync(stagedCap);
    }
    const bucket = adminStorageBucket?.() || null;
    if (bucket) {
      try {
        await bucket.file(manifest.captionsStoragePath).delete({ ignoreNotFound: true });
      } catch {
        // ignore if unavailable
      }
    }

    const nowIso = new Date().toISOString();
    db.prepare(`
      UPDATE academy_video_assets
      SET has_captions = 0, captions_size_bytes = 0, updated_at_iso = ?
      WHERE course_id = ?
    `).run(nowIso, courseId);

    const saved = mapAssetRow(db.prepare("SELECT * FROM academy_video_assets WHERE course_id = ?").get(courseId));
    syncAssetMetadataToFirestore(saved);
    return res.json({ success: true, asset: saved });
  });

  // HM / Super Admin ONLY: Per-lesson analytics + missing-video report + signed-URL audit trail
  app.get("/api/academy/videos/analytics", async (req: Request, res: Response) => {
    const actor = await resolveActor(req);
    if (!actor) return res.status(401).json({ error: "Authentication required." });
    if (!isHmOrSuper(actor)) {
      return res.status(403).json({
        error: "FORBIDDEN",
        message: "Only Head Master (HM) or Super Admin can view E-Academy video analytics.",
      });
    }

    const assets = (db.prepare("SELECT * FROM academy_video_assets ORDER BY global_order ASC").all() as any[]).map(mapAssetRow);
    const progressRows = db.prepare("SELECT * FROM academy_video_progress").all() as any[];
    const byCourse = new Map<string, any[]>();
    for (const p of progressRows) {
      const list = byCourse.get(String(p.course_id)) || [];
      list.push(p);
      byCourse.set(String(p.course_id), list);
    }

    const lessons = assets.map((a) => {
      const rows = byCourse.get(a.courseId) || [];
      const starts = rows.filter((r) => Boolean(r.started_at_iso)).length;
      const completions = rows.filter((r) => Boolean(r.completed)).length;
      const incomplete = rows.filter((r) => !r.completed && Number(r.max_position_sec || 0) > 0);
      const avgDropOffPct =
        incomplete.length > 0
          ? Math.round(incomplete.reduce((s, r) => s + Number(r.watch_pct || 0), 0) / incomplete.length)
          : null;
      const avgDropOffSec =
        incomplete.length > 0
          ? Math.round(incomplete.reduce((s, r) => s + Number(r.max_position_sec || 0), 0) / incomplete.length)
          : null;
      const quizPassedAfterVideo = rows.filter((r) => Boolean(r.quiz_passed_after_video)).length;

      return {
        courseId: a.courseId,
        displayLabel: a.displayLabel,
        title: a.title,
        level: a.level,
        lessonNumber: a.lessonNumber,
        globalOrder: a.globalOrder,
        videoStatus: a.videoStatus,
        starts,
        completions,
        completionRatePct: starts > 0 ? Math.round((completions / starts) * 100) : 0,
        avgDropOffPct,
        avgDropOffSec,
        quizPassedAfterVideo,
      };
    });

    const missingReport = assets
      .filter((a) => a.videoStatus === "missing")
      .map((a) => ({
        courseId: a.courseId,
        displayLabel: a.displayLabel,
        title: a.title,
        expectedStoragePath: a.videoStoragePath,
        expectedCaptionsPath: a.captionsStoragePath,
      }));

    const auditLogs = db
      .prepare("SELECT * FROM academy_video_signed_url_audit ORDER BY issued_at_iso DESC LIMIT 100")
      .all();

    return res.json({
      summary: {
        totalLessons: assets.length,
        missingCount: assets.filter((a) => a.videoStatus === "missing").length,
        uploadedCount: assets.filter((a) => a.videoStatus === "uploaded").length,
        approvedCount: assets.filter((a) => a.videoStatus === "approved").length,
        totalStarts: lessons.reduce((s, l) => s + l.starts, 0),
        totalCompletions: lessons.reduce((s, l) => s + l.completions, 0),
        totalQuizPassesAfterVideo: lessons.reduce((s, l) => s + l.quizPassedAfterVideo, 0),
      },
      lessons,
      missingReport,
      auditLogs,
    });
  });
}
