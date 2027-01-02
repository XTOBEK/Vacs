import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import express from "express";
import Database from "better-sqlite3";
import {
  ACADEMY_VIDEO_MANIFEST,
  ACADEMY_VIDEO_SIGNED_URL_TTL_SECONDS,
  ACADEMY_VIDEO_WATCH_THRESHOLD_PCT,
  checkVideoAccess,
  convertSrtToVtt,
  countSrtCues,
  evaluateVideoCompletionEligibility,
  extractTranscriptFromSrt,
  formatLevelLessonLabel,
  getNextVideoLesson,
  getPreviousVideoLesson,
  getVideoManifestEntry,
} from "../src/lib/academyVideoManifest";
import { TIERED_ACADEMY_COURSES } from "../src/lib/academyTieredCurriculum";
import { registerAcademyVideoRoutes, type VideoActorContext } from "../server/academyVideoRoutes";

async function runTests() {
  let passed = 0;
  const test = async (name: string, fn: () => void | Promise<void>) => {
    await fn();
    passed += 1;
    console.log(`PASS: ${name}`);
  };

  // 1. Manifest completeness & Level 2 • Lesson 1 mapping
  await test("manifest contains all 21 lessons mapped 1:1 with curriculum", () => {
    assert.equal(ACADEMY_VIDEO_MANIFEST.length, 21);
    assert.equal(TIERED_ACADEMY_COURSES.length, 21);

    const l2l1 = getVideoManifestEntry("t2-mobility-falls");
    assert.ok(l2l1);
    assert.equal(l2l1.level, 2);
    assert.equal(l2l1.lesson, 1);
    assert.equal(l2l1.globalOrder, 6);
    assert.equal(formatLevelLessonLabel(l2l1.level, l2l1.lesson), "Level 2 • Lesson 1");
    assert.equal(
      l2l1.storagePath,
      "academy-videos/level2/level2-lesson1-t2-mobility-falls.mp4"
    );

    const l1New = getVideoManifestEntry("t1-new-topics");
    assert.ok(l1New);
    assert.equal(l1New.videoFile, "level1-lesson5-t1-new-topics.mp4");
    const l4New = getVideoManifestEntry("t4-new-topics");
    assert.ok(l4New);
    assert.equal(l4New.videoFile, "level4-lesson6-t4-new-topics.mp4");

    for (const entry of ACADEMY_VIDEO_MANIFEST) {
      const course = TIERED_ACADEMY_COURSES.find((c) => c.id === entry.courseId);
      assert.ok(course, `Missing course for ${entry.courseId}`);
      assert.equal(course.displayLabel, `Level ${entry.level} • Lesson ${entry.lesson}`);
      assert.equal(course.videoStoragePath, entry.storagePath);
      assert.equal(course.captionsStoragePath, entry.captionsStoragePath);
      assert.equal(course.videoStatus, "missing");
    }
  });

  // 2. Cross-level navigation
  await test("next/prev navigation crosses level boundaries cleanly", () => {
    const nextAfterL1L5 = getNextVideoLesson("t1-new-topics");
    assert.ok(nextAfterL1L5);
    assert.equal(nextAfterL1L5.courseId, "t2-mobility-falls");
    assert.equal(formatLevelLessonLabel(nextAfterL1L5.level, nextAfterL1L5.lesson), "Level 2 • Lesson 1");

    const prevBeforeL2L1 = getPreviousVideoLesson("t2-mobility-falls");
    assert.ok(prevBeforeL2L1);
    assert.equal(prevBeforeL2L1.courseId, "t1-new-topics");
    assert.equal(getNextVideoLesson("t4-new-topics"), null);
  });

  // 3. Access control policy checks
  await test("checkVideoAccess enforces fee-status, approval, and RBAC gates", () => {
    // Unpaid student denied Level 1
    assert.equal(
      checkVideoAccess({ role: "ACADEMY_STUDENT", level: 1, paidLevels: [], videoStatus: "approved" }).allowed,
      false
    );
    // Paid Level 1 student denied Level 2
    assert.equal(
      checkVideoAccess({ role: "ACADEMY_STUDENT", level: 2, paidLevels: [1], videoStatus: "approved" }).code,
      "LEVEL_UNPAID"
    );
    // Paid Level 1 student denied unapproved video
    assert.equal(
      checkVideoAccess({ role: "ACADEMY_STUDENT", level: 1, paidLevels: [1], videoStatus: "uploaded" }).code,
      "VIDEO_NOT_APPROVED"
    );
    // Paid Level 1 student allowed approved Level 1
    assert.equal(
      checkVideoAccess({ role: "ACADEMY_STUDENT", level: 1, paidLevels: [1], videoStatus: "approved" }).allowed,
      true
    );
    // HM can preview uploaded (not yet approved) video
    assert.equal(
      checkVideoAccess({ role: "HM", level: 3, paidLevels: [], videoStatus: "uploaded" }).allowed,
      true
    );
    // Public / client / referral partner denied
    assert.equal(
      checkVideoAccess({ role: "CLIENT", level: 1, paidLevels: [1], videoStatus: "approved" }).code,
      "FORBIDDEN_ROLE"
    );
    assert.equal(
      checkVideoAccess({ role: "REFERRAL_PARTNER", level: 1, paidLevels: [1], videoStatus: "approved" }).code,
      "FORBIDDEN_ROLE"
    );
  });

  // 4. Completion threshold + SRT->VTT
  await test("80% watch threshold and SRT-to-VTT conversion work", () => {
    assert.equal(ACADEMY_VIDEO_WATCH_THRESHOLD_PCT, 80);
    assert.equal(
      evaluateVideoCompletionEligibility({
        watchPct: 79,
        quizPassed: true,
        checklistDone: true,
        hasApprovedVideo: true,
      }).canComplete,
      false
    );
    assert.equal(
      evaluateVideoCompletionEligibility({
        watchPct: 80,
        quizPassed: true,
        checklistDone: true,
        hasApprovedVideo: true,
      }).canComplete,
      true
    );
    const vtt = convertSrtToVtt("1\n00:00:01,000 --> 00:00:03,500\nHello VACS\n");
    assert.ok(vtt.startsWith("WEBVTT"));
    assert.ok(vtt.includes("00:00:01.000 --> 00:00:03.500"));
  });

  // 5. Storage & Firestore rules structural negative checks
  await test("storage.rules and firestore.rules deny public and direct student video access", () => {
    const storageRules = fs.readFileSync(path.resolve("storage.rules"), "utf8");
    assert.match(storageRules, /match\s+\/academy-videos\/\{allPaths=\*\*\}/);
    assert.match(storageRules, /allow list:\s*if isHmOrSuperAdmin\(\)/);
    assert.match(storageRules, /allow read:\s*if isHmOrSuperAdmin\(\)/);
    assert.doesNotMatch(storageRules, /allow read:\s*if true/);
    assert.doesNotMatch(storageRules, /allow list:\s*if true/);

    const fsRules = fs.readFileSync(path.resolve("firestore.rules"), "utf8");
    assert.match(fsRules, /match\s+\/academy_video_signed_url_audit\/\{auditId\}/);
    assert.match(fsRules, /allow create, update, delete:\s*if false/);
  });

  // 6. Live Express integration tests with in-memory SQLite + temp private staging
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "vacs-video-test-"));
  const db = new Database(":memory:");
  const app = express();
  app.use(express.json());

  const actorMap: Record<string, VideoActorContext> = {
    hm: { uid: "hm-1", email: "hm@vacs.local", role: "HM", isSuper: false, fullName: "Head Master" },
    unpaid: { uid: "stu-unpaid", email: "unpaid@vacs.local", role: "ACADEMY_STUDENT", isSuper: false, fullName: "Unpaid Student" },
    paidL1: { uid: "stu-l1", email: "l1@vacs.local", role: "ACADEMY_STUDENT", isSuper: false, fullName: "Level 1 Student" },
  };
  const paidLevelsMap: Record<string, number[]> = {
    "stu-unpaid": [],
    "stu-l1": [1],
  };

  registerAcademyVideoRoutes({
    app,
    db,
    adminStorageBucket: () => null,
    resolveActor: async (req) => {
      const key = String(req.headers["x-test-actor"] || "");
      return actorMap[key] || null;
    },
    getFeeEntitlement: (userId) => ({ paidLevels: paidLevelsMap[userId] || [], fullTuitionPaid: false }),
    privateStagingRoot: tmpDir,
    signingSecret: "test-secret-key-for-unit-tests-only",
  });

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, resolve));
  const addr = server.address() as any;
  const baseUrl = `http://127.0.0.1:${addr.port}`;

  try {
    await test("unauthenticated catalog request returns 401", async () => {
      const res = await fetch(`${baseUrl}/api/academy/videos/catalog`);
      assert.equal(res.status, 401);
    });

    await test("student cannot upload video (403); HM uploads and transitions missing -> uploaded -> approved", async () => {
      const mp4Sample = Buffer.from("fake-mp4-binary-content-for-staging-test");
      const stuRes = await fetch(`${baseUrl}/api/academy/videos/t1-ethics-boundaries/upload?kind=video`, {
        method: "POST",
        headers: { "x-test-actor": "paidL1", "content-type": "video/mp4" },
        body: mp4Sample,
      });
      assert.equal(stuRes.status, 403);

      const hmUpRes = await fetch(`${baseUrl}/api/academy/videos/t1-ethics-boundaries/upload?kind=video`, {
        method: "POST",
        headers: { "x-test-actor": "hm", "content-type": "video/mp4" },
        body: mp4Sample,
      });
      assert.equal(hmUpRes.status, 200);
      const upJson = (await hmUpRes.json()) as any;
      assert.equal(upJson.storageDestination, "LOCAL_PRIVATE_STAGING");
      assert.equal(upJson.asset.videoStatus, "uploaded");

      // Paid student still blocked while status is 'uploaded'
      const preApprove = await fetch(`${baseUrl}/api/academy/videos/t1-ethics-boundaries/signed-url`, {
        method: "POST",
        headers: { "x-test-actor": "paidL1" },
      });
      assert.equal(preApprove.status, 403);

      // HM approves
      const approveRes = await fetch(`${baseUrl}/api/academy/videos/t1-ethics-boundaries/status`, {
        method: "PATCH",
        headers: { "x-test-actor": "hm", "content-type": "application/json" },
        body: JSON.stringify({ status: "approved" }),
      });
      assert.equal(approveRes.status, 200);
      const appJson = (await approveRes.json()) as any;
      assert.equal(appJson.asset.videoStatus, "approved");
    });

    await test("signed-url enforces fee gating, 5-min TTL, audit logs, and rejects tampered tokens", async () => {
      // Unpaid student denied
      const deniedRes = await fetch(`${baseUrl}/api/academy/videos/t1-ethics-boundaries/signed-url`, {
        method: "POST",
        headers: { "x-test-actor": "unpaid" },
      });
      assert.equal(deniedRes.status, 403);

      // Paid L1 student allowed L1 with 5-min TTL
      const okRes = await fetch(`${baseUrl}/api/academy/videos/t1-ethics-boundaries/signed-url`, {
        method: "POST",
        headers: { "x-test-actor": "paidL1" },
      });
      assert.equal(okRes.status, 200);
      const okJson = (await okRes.json()) as any;
      assert.equal(okJson.ttlSeconds, ACADEMY_VIDEO_SIGNED_URL_TTL_SECONDS);
      assert.ok(String(okJson.videoUrl).startsWith("/api/academy/videos/stream/"));

      // Stream works with valid token
      const streamOk = await fetch(`${baseUrl}${okJson.videoUrl}`);
      assert.equal(streamOk.status, 200);

      // Tampered token rejected
      const streamBad = await fetch(`${baseUrl}${okJson.videoUrl}tampered`);
      assert.equal(streamBad.status, 403);

      // Paid L1 student denied L2
      const crossLevelRes = await fetch(`${baseUrl}/api/academy/videos/t2-mobility-falls/signed-url`, {
        method: "POST",
        headers: { "x-test-actor": "paidL1" },
      });
      assert.equal(crossLevelRes.status, 403);

      // Audit logs captured both issued and denied events
      const auditCount = (db.prepare("SELECT COUNT(*) AS c FROM academy_video_signed_url_audit").get() as any).c;
      assert.ok(auditCount >= 4, `Expected >= 4 audit rows, got ${auditCount}`);
    });

    await test("watch progress enforces 80% completion gate and analytics report reflects it", async () => {
      const belowRes = await fetch(`${baseUrl}/api/academy/videos/t1-ethics-boundaries/progress`, {
        method: "POST",
        headers: { "x-test-actor": "paidL1", "content-type": "application/json" },
        body: JSON.stringify({ positionSec: 70, durationSec: 100, markStarted: true }),
      });
      assert.equal(belowRes.status, 200);
      const belowJson = (await belowRes.json()) as any;
      assert.equal(belowJson.progress.completed, false);

      const aboveRes = await fetch(`${baseUrl}/api/academy/videos/t1-ethics-boundaries/progress`, {
        method: "POST",
        headers: { "x-test-actor": "paidL1", "content-type": "application/json" },
        body: JSON.stringify({ positionSec: 85, durationSec: 100, markStarted: true }),
      });
      assert.equal(aboveRes.status, 200);
      const aboveJson = (await aboveRes.json()) as any;
      assert.equal(aboveJson.progress.completed, true);

      // Student cannot view analytics
      const stuAn = await fetch(`${baseUrl}/api/academy/videos/analytics`, {
        headers: { "x-test-actor": "paidL1" },
      });
      assert.equal(stuAn.status, 403);

      // HM views analytics & missing report (20 still missing)
      const hmAn = await fetch(`${baseUrl}/api/academy/videos/analytics`, {
        headers: { "x-test-actor": "hm" },
      });
      assert.equal(hmAn.status, 200);
      const anJson = (await hmAn.json()) as any;
      assert.equal(anJson.summary.approvedCount, 1);
      assert.equal(anJson.summary.missingCount, 20);
      assert.equal(anJson.summary.totalStarts, 1);
      assert.equal(anJson.summary.totalCompletions, 1);
      assert.equal(anJson.missingReport.length, 20);
    });

    await test("inline SRT captions editor saves, extracts transcript, streams VTT, blocks students, and clears cleanly", async () => {
      const sampleSrt = [
        "1",
        "00:00:00,000 --> 00:00:03,500",
        "Welcome to Visiting Angels E-Academy.",
        "",
        "2",
        "00:00:03,500 --> 00:00:07,000",
        "Always wash your hands before care.",
      ].join("\n");

      assert.equal(countSrtCues(sampleSrt), 2);
      assert.equal(
        extractTranscriptFromSrt(sampleSrt),
        "Welcome to Visiting Angels E-Academy.\nAlways wash your hands before care."
      );

      // Before saving SRT, signed-url has no captionsUrl
      const beforeSigned = (await (await fetch(`${baseUrl}/api/academy/videos/t1-ethics-boundaries/signed-url`, {
        method: "POST",
        headers: { "x-test-actor": "paidL1" },
      })).json()) as any;
      assert.equal(beforeSigned.captionsUrl, null);
      assert.equal(beforeSigned.hasCaptions, false);

      // Student cannot write or read captions editor
      const stuPut = await fetch(`${baseUrl}/api/academy/videos/t1-ethics-boundaries/captions`, {
        method: "PUT",
        headers: { "x-test-actor": "paidL1", "content-type": "application/json" },
        body: JSON.stringify({ content: sampleSrt }),
      });
      assert.equal(stuPut.status, 403);

      // Invalid SRT without timestamps rejected
      const badPut = await fetch(`${baseUrl}/api/academy/videos/t1-ethics-boundaries/captions`, {
        method: "PUT",
        headers: { "x-test-actor": "hm", "content-type": "application/json" },
        body: JSON.stringify({ content: "Just plain text without timestamps" }),
      });
      assert.equal(badPut.status, 400);

      // HM saves valid SRT via inline endpoint
      const saveRes = await fetch(`${baseUrl}/api/academy/videos/t1-ethics-boundaries/captions`, {
        method: "PUT",
        headers: { "x-test-actor": "hm", "content-type": "application/json" },
        body: JSON.stringify({ content: sampleSrt, autoSyncTranscript: true }),
      });
      assert.equal(saveRes.status, 200);
      const saveJson = (await saveRes.json()) as any;
      assert.equal(saveJson.cueCount, 2);
      assert.equal(saveJson.asset.hasCaptions, true);
      assert.match(saveJson.asset.transcript, /Visiting Angels E-Academy/);

      // GET captions returns saved text
      const getRes = await fetch(`${baseUrl}/api/academy/videos/t1-ethics-boundaries/captions`, {
        headers: { "x-test-actor": "hm" },
      });
      assert.equal(getRes.status, 200);
      const getJson = (await getRes.json()) as any;
      assert.equal(getJson.cueCount, 2);
      assert.equal(getJson.exists, true);

      // Now signed-url includes captionsUrl + transcript and streams valid WEBVTT
      const afterSigned = (await (await fetch(`${baseUrl}/api/academy/videos/t1-ethics-boundaries/signed-url`, {
        method: "POST",
        headers: { "x-test-actor": "paidL1" },
      })).json()) as any;
      assert.equal(afterSigned.hasCaptions, true);
      assert.ok(afterSigned.captionsUrl);
      assert.match(afterSigned.transcript, /wash your hands/);

      const vttRes = await fetch(`${baseUrl}${afterSigned.captionsUrl}`);
      assert.equal(vttRes.status, 200);
      const vttText = await vttRes.text();
      assert.ok(vttText.startsWith("WEBVTT"));
      assert.ok(vttText.includes("00:00:00.000 --> 00:00:03.500"));

      // DELETE clears captions cleanly
      const delRes = await fetch(`${baseUrl}/api/academy/videos/t1-ethics-boundaries/captions`, {
        method: "DELETE",
        headers: { "x-test-actor": "hm" },
      });
      assert.equal(delRes.status, 200);
      const delJson = (await delRes.json()) as any;
      assert.equal(delJson.asset.hasCaptions, false);
    });
  } finally {
    server.close();
    db.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }

  console.log(`\nacademyVideos.test.ts: ${passed}/${passed} passed`);
}

runTests().catch((err) => {
  console.error("TEST FAILURE:", err);
  process.exit(1);
});
