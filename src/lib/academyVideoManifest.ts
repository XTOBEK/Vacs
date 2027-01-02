export type AcademyVideoStatus = "missing" | "uploaded" | "approved";

export interface AcademyVideoManifestEntry {
  globalOrder: number;
  level: 1 | 2 | 3 | 4;
  lesson: number;
  courseId: string;
  title: string;
  videoFile: string;
  captionsFile: string;
  storagePath: string;
  captionsStoragePath: string;
  durationMins: number;
}

export const ACADEMY_VIDEO_WATCH_THRESHOLD_PCT = 80;
export const ACADEMY_VIDEO_SIGNED_URL_TTL_SECONDS = 300; // 5 minutes

export const ACADEMY_VIDEO_MANIFEST: AcademyVideoManifestEntry[] = [
  {
    globalOrder: 1,
    level: 1,
    lesson: 1,
    courseId: "t1-ethics-boundaries",
    title: "Non-Medical Scope, Ethics & VACS Shift Rules",
    videoFile: "level1-lesson1-t1-ethics-boundaries.mp4",
    captionsFile: "level1-lesson1-t1-ethics-boundaries.srt",
    storagePath: "academy-videos/level1/level1-lesson1-t1-ethics-boundaries.mp4",
    captionsStoragePath: "academy-videos/level1/level1-lesson1-t1-ethics-boundaries.srt",
    durationMins: 15,
  },
  {
    globalOrder: 2,
    level: 1,
    lesson: 2,
    courseId: "t1-hygiene-sanitation",
    title: "Home Hygiene, Handwashing & Clean Spaces",
    videoFile: "level1-lesson2-t1-hygiene-sanitation.mp4",
    captionsFile: "level1-lesson2-t1-hygiene-sanitation.srt",
    storagePath: "academy-videos/level1/level1-lesson2-t1-hygiene-sanitation.mp4",
    captionsStoragePath: "academy-videos/level1/level1-lesson2-t1-hygiene-sanitation.srt",
    durationMins: 15,
  },
  {
    globalOrder: 3,
    level: 1,
    lesson: 3,
    courseId: "t1-dignity-privacy",
    title: "Client Dignity, Respect & Household Privacy",
    videoFile: "level1-lesson3-t1-dignity-privacy.mp4",
    captionsFile: "level1-lesson3-t1-dignity-privacy.srt",
    storagePath: "academy-videos/level1/level1-lesson3-t1-dignity-privacy.mp4",
    captionsStoragePath: "academy-videos/level1/level1-lesson3-t1-dignity-privacy.srt",
    durationMins: 12,
  },
  {
    globalOrder: 4,
    level: 1,
    lesson: 4,
    courseId: "t1-nutrition-hydration",
    title: "Safe Meals, Upright Posture & Hydration Logs",
    videoFile: "level1-lesson4-t1-nutrition-hydration.mp4",
    captionsFile: "level1-lesson4-t1-nutrition-hydration.srt",
    storagePath: "academy-videos/level1/level1-lesson4-t1-nutrition-hydration.mp4",
    captionsStoragePath: "academy-videos/level1/level1-lesson4-t1-nutrition-hydration.srt",
    durationMins: 15,
  },
  {
    globalOrder: 5,
    level: 1,
    lesson: 5,
    courseId: "t1-new-topics",
    title: "New Topics: Body Positions, Safeguarding, Spills & Fire",
    videoFile: "level1-lesson5-t1-new-topics.mp4",
    captionsFile: "level1-lesson5-t1-new-topics.srt",
    storagePath: "academy-videos/level1/level1-lesson5-t1-new-topics.mp4",
    captionsStoragePath: "academy-videos/level1/level1-lesson5-t1-new-topics.srt",
    durationMins: 1,
  },
  {
    globalOrder: 6,
    level: 2,
    lesson: 1,
    courseId: "t2-mobility-falls",
    title: "Safe Transfers, Ergonomics & Dizziness Prevention",
    videoFile: "level2-lesson1-t2-mobility-falls.mp4",
    captionsFile: "level2-lesson1-t2-mobility-falls.srt",
    storagePath: "academy-videos/level2/level2-lesson1-t2-mobility-falls.mp4",
    captionsStoragePath: "academy-videos/level2/level2-lesson1-t2-mobility-falls.srt",
    durationMins: 18,
  },
  {
    globalOrder: 7,
    level: 2,
    lesson: 2,
    courseId: "t2-personal-care-adls",
    title: "Bathing Dignity, Grooming & Skin Checks",
    videoFile: "level2-lesson2-t2-personal-care-adls.mp4",
    captionsFile: "level2-lesson2-t2-personal-care-adls.srt",
    storagePath: "academy-videos/level2/level2-lesson2-t2-personal-care-adls.mp4",
    captionsStoragePath: "academy-videos/level2/level2-lesson2-t2-personal-care-adls.srt",
    durationMins: 18,
  },
  {
    globalOrder: 8,
    level: 2,
    lesson: 3,
    courseId: "t2-wellness-logs",
    title: "Wellness Observation Logs (Reading vs. Diagnosing)",
    videoFile: "level2-lesson3-t2-wellness-logs.mp4",
    captionsFile: "level2-lesson3-t2-wellness-logs.srt",
    storagePath: "academy-videos/level2/level2-lesson3-t2-wellness-logs.mp4",
    captionsStoragePath: "academy-videos/level2/level2-lesson3-t2-wellness-logs.srt",
    durationMins: 20,
  },
  {
    globalOrder: 9,
    level: 2,
    lesson: 4,
    courseId: "t2-home-hazards-firstaid",
    title: "Home Safety Walkthrough & Basic First Aid",
    videoFile: "level2-lesson4-t2-home-hazards-firstaid.mp4",
    captionsFile: "level2-lesson4-t2-home-hazards-firstaid.srt",
    storagePath: "academy-videos/level2/level2-lesson4-t2-home-hazards-firstaid.mp4",
    captionsStoragePath: "academy-videos/level2/level2-lesson4-t2-home-hazards-firstaid.srt",
    durationMins: 16,
  },
  {
    globalOrder: 10,
    level: 2,
    lesson: 5,
    courseId: "t2-new-topics",
    title: "New Topics: Mobility, Warning Signs & Scope Boundaries",
    videoFile: "level2-lesson5-t2-new-topics.mp4",
    captionsFile: "level2-lesson5-t2-new-topics.srt",
    storagePath: "academy-videos/level2/level2-lesson5-t2-new-topics.mp4",
    captionsStoragePath: "academy-videos/level2/level2-lesson5-t2-new-topics.srt",
    durationMins: 1,
  },
  {
    globalOrder: 11,
    level: 3,
    lesson: 1,
    courseId: "t3-dementia-cognitive",
    title: "Memory Care, Dementia & Sundowning Support",
    videoFile: "level3-lesson1-t3-dementia-cognitive.mp4",
    captionsFile: "level3-lesson1-t3-dementia-cognitive.srt",
    storagePath: "academy-videos/level3/level3-lesson1-t3-dementia-cognitive.mp4",
    captionsStoragePath: "academy-videos/level3/level3-lesson1-t3-dementia-cognitive.srt",
    durationMins: 25,
  },
  {
    globalOrder: 12,
    level: 3,
    lesson: 2,
    courseId: "t3-behavioral-deescalation",
    title: "Calm De-escalation & Sudden Confusion Checks",
    videoFile: "level3-lesson2-t3-behavioral-deescalation.mp4",
    captionsFile: "level3-lesson2-t3-behavioral-deescalation.srt",
    storagePath: "academy-videos/level3/level3-lesson2-t3-behavioral-deescalation.mp4",
    captionsStoragePath: "academy-videos/level3/level3-lesson2-t3-behavioral-deescalation.srt",
    durationMins: 22,
  },
  {
    globalOrder: 13,
    level: 3,
    lesson: 3,
    courseId: "t3-chronic-routine",
    title: "Post-Hospital & Chronic Routine Support",
    videoFile: "level3-lesson3-t3-chronic-routine.mp4",
    captionsFile: "level3-lesson3-t3-chronic-routine.srt",
    storagePath: "academy-videos/level3/level3-lesson3-t3-chronic-routine.mp4",
    captionsStoragePath: "academy-videos/level3/level3-lesson3-t3-chronic-routine.srt",
    durationMins: 25,
  },
  {
    globalOrder: 14,
    level: 3,
    lesson: 4,
    courseId: "t3-family-handover",
    title: "Family Liaison, SBAR Reports & Day-7 Handovers",
    videoFile: "level3-lesson4-t3-family-handover.mp4",
    captionsFile: "level3-lesson4-t3-family-handover.srt",
    storagePath: "academy-videos/level3/level3-lesson4-t3-family-handover.mp4",
    captionsStoragePath: "academy-videos/level3/level3-lesson4-t3-family-handover.srt",
    durationMins: 18,
  },
  {
    globalOrder: 15,
    level: 3,
    lesson: 5,
    courseId: "t3-new-topics",
    title: "New Topics: Mood, Repositioning & Sudden Confusion",
    videoFile: "level3-lesson5-t3-new-topics.mp4",
    captionsFile: "level3-lesson5-t3-new-topics.srt",
    storagePath: "academy-videos/level3/level3-lesson5-t3-new-topics.mp4",
    captionsStoragePath: "academy-videos/level3/level3-lesson5-t3-new-topics.srt",
    durationMins: 1,
  },
  {
    globalOrder: 16,
    level: 4,
    lesson: 1,
    courseId: "t4-bedbound-skin",
    title: "Bedbound Comfort & Pressure Injury Prevention",
    videoFile: "level4-lesson1-t4-bedbound-skin.mp4",
    captionsFile: "level4-lesson1-t4-bedbound-skin.srt",
    storagePath: "academy-videos/level4/level4-lesson1-t4-bedbound-skin.mp4",
    captionsStoragePath: "academy-videos/level4/level4-lesson1-t4-bedbound-skin.srt",
    durationMins: 25,
  },
  {
    globalOrder: 17,
    level: 4,
    lesson: 2,
    courseId: "t4-palliative-companion",
    title: "Palliative & End-of-Life Companion Support",
    videoFile: "level4-lesson2-t4-palliative-companion.mp4",
    captionsFile: "level4-lesson2-t4-palliative-companion.srt",
    storagePath: "academy-videos/level4/level4-lesson2-t4-palliative-companion.mp4",
    captionsStoragePath: "academy-videos/level4/level4-lesson2-t4-palliative-companion.srt",
    durationMins: 25,
  },
  {
    globalOrder: 18,
    level: 4,
    lesson: 3,
    courseId: "t4-emergency-triage",
    title: "Urgent Stabilization & Emergency Dispatch (112 + RN)",
    videoFile: "level4-lesson3-t4-emergency-triage.mp4",
    captionsFile: "level4-lesson3-t4-emergency-triage.srt",
    storagePath: "academy-videos/level4/level4-lesson3-t4-emergency-triage.mp4",
    captionsStoragePath: "academy-videos/level4/level4-lesson3-t4-emergency-triage.srt",
    durationMins: 25,
  },
  {
    globalOrder: 19,
    level: 4,
    lesson: 4,
    courseId: "t4-mentorship-audits",
    title: "Peer Mentoring & Field Coaching Standards",
    videoFile: "level4-lesson4-t4-mentorship-audits.mp4",
    captionsFile: "level4-lesson4-t4-mentorship-audits.srt",
    storagePath: "academy-videos/level4/level4-lesson4-t4-mentorship-audits.mp4",
    captionsStoragePath: "academy-videos/level4/level4-lesson4-t4-mentorship-audits.srt",
    durationMins: 20,
  },
  {
    globalOrder: 20,
    level: 4,
    lesson: 5,
    courseId: "t4-sbar-quality-documentation",
    title: "Quality Audits, Shift Verification & Zero-Error Logs",
    videoFile: "level4-lesson5-t4-sbar-quality-documentation.mp4",
    captionsFile: "level4-lesson5-t4-sbar-quality-documentation.srt",
    storagePath: "academy-videos/level4/level4-lesson5-t4-sbar-quality-documentation.mp4",
    captionsStoragePath: "academy-videos/level4/level4-lesson5-t4-sbar-quality-documentation.srt",
    durationMins: 20,
  },
  {
    globalOrder: 21,
    level: 4,
    lesson: 6,
    courseId: "t4-new-topics",
    title: "New Topics: Emergency Awareness & Bedbound Oral Care",
    videoFile: "level4-lesson6-t4-new-topics.mp4",
    captionsFile: "level4-lesson6-t4-new-topics.srt",
    storagePath: "academy-videos/level4/level4-lesson6-t4-new-topics.mp4",
    captionsStoragePath: "academy-videos/level4/level4-lesson6-t4-new-topics.srt",
    durationMins: 1,
  },
];

const MANIFEST_BY_COURSE_ID = new Map<string, AcademyVideoManifestEntry>(
  ACADEMY_VIDEO_MANIFEST.map((entry) => [entry.courseId, entry])
);

export function getVideoManifestEntry(courseId: string): AcademyVideoManifestEntry | null {
  return MANIFEST_BY_COURSE_ID.get(String(courseId || "").trim()) || null;
}

export function formatLevelLessonLabel(level: number, lesson: number): string {
  return `Level ${level} • Lesson ${lesson}`;
}

export function getNextVideoLesson(courseId: string): AcademyVideoManifestEntry | null {
  const current = getVideoManifestEntry(courseId);
  if (!current) return null;
  return ACADEMY_VIDEO_MANIFEST.find((item) => item.globalOrder === current.globalOrder + 1) || null;
}

export function getPreviousVideoLesson(courseId: string): AcademyVideoManifestEntry | null {
  const current = getVideoManifestEntry(courseId);
  if (!current) return null;
  return ACADEMY_VIDEO_MANIFEST.find((item) => item.globalOrder === current.globalOrder - 1) || null;
}

export interface VideoAccessCheckInput {
  role: string;
  isSuper?: boolean;
  level: 1 | 2 | 3 | 4;
  paidLevels: number[];
  fullTuitionPaid?: boolean;
  videoStatus: AcademyVideoStatus;
}

export interface VideoAccessCheckResult {
  allowed: boolean;
  reason: string;
  code: "OK" | "FORBIDDEN_ROLE" | "LEVEL_UNPAID" | "VIDEO_NOT_APPROVED" | "VIDEO_MISSING";
}

export function checkVideoAccess(input: VideoAccessCheckInput): VideoAccessCheckResult {
  const role = String(input.role || "").trim().toUpperCase();
  const isAdminPreviewer =
    Boolean(input.isSuper) ||
    ["SUPERADMIN", "SUPER_ADMIN", "HM", "HEAD_MASTER", "RN", "INSTRUCTOR", "ACADEMY_INSTRUCTOR"].includes(role);

  if (isAdminPreviewer) {
    if (input.videoStatus === "missing") {
      return { allowed: false, code: "VIDEO_MISSING", reason: "Video file has not been uploaded yet." };
    }
    return { allowed: true, code: "OK", reason: "Authorized staff/admin preview." };
  }

  // Internal staff caregivers have tuition waived per VACS policy
  if (role === "CAREGIVER" || role === "STAFF") {
    if (input.videoStatus !== "approved") {
      return {
        allowed: false,
        code: "VIDEO_NOT_APPROVED",
        reason: "This lesson video is still waiting for Head Master approval.",
      };
    }
    return { allowed: true, code: "OK", reason: "Authorized internal caregiver learner." };
  }

  // Public students require verified fee-status for the requested level + approved video
  if (role === "ACADEMY_STUDENT" || role === "STUDENT") {
    const paidSet = new Set((input.paidLevels || []).map(Number));
    const levelPaid = Boolean(input.fullTuitionPaid) || paidSet.has(Number(input.level));
    if (!levelPaid) {
      return {
        allowed: false,
        code: "LEVEL_UNPAID",
        reason: `Tuition for Level ${input.level} is required before watching this lesson video.`,
      };
    }
    if (input.videoStatus !== "approved") {
      return {
        allowed: false,
        code: input.videoStatus === "missing" ? "VIDEO_MISSING" : "VIDEO_NOT_APPROVED",
        reason: "This lesson video is being finalized and will be available shortly.",
      };
    }
    return { allowed: true, code: "OK", reason: "Enrolled and fee-verified for this level." };
  }

  return {
    allowed: false,
    code: "FORBIDDEN_ROLE",
    reason: "Your account role does not have access to E-Academy lesson videos.",
  };
}

export function evaluateVideoCompletionEligibility(params: {
  watchPct: number;
  quizPassed: boolean;
  checklistDone: boolean;
  hasApprovedVideo: boolean;
  thresholdPct?: number;
}): { canComplete: boolean; blockers: string[] } {
  const threshold = params.thresholdPct ?? ACADEMY_VIDEO_WATCH_THRESHOLD_PCT;
  const blockers: string[] = [];
  if (params.hasApprovedVideo && Number(params.watchPct || 0) < threshold) {
    blockers.push(`Watch at least ${threshold}% of the lesson video (currently ${Math.round(Number(params.watchPct || 0))}%).`);
  }
  if (!params.quizPassed) {
    blockers.push("Pass the lesson check quiz.");
  }
  if (!params.checklistDone) {
    blockers.push("Complete the lesson checklist.");
  }
  return { canComplete: blockers.length === 0, blockers };
}

export function convertSrtToVtt(srtContent: string): string {
  const clean = String(srtContent || "").replace(/\r\n/g, "\n").replace(/\r/g, "\n").trim();
  if (!clean) return "WEBVTT\n\n";
  if (clean.startsWith("WEBVTT")) return clean;
  const converted = clean.replace(/(\d{2}:\d{2}:\d{2}),(\d{3})/g, "$1.$2");
  return `WEBVTT\n\n${converted}\n`;
}

export function countSrtCues(content: string): number {
  const clean = String(content || "").replace(/\r\n/g, "\n").replace(/\r/g, "\n").trim();
  if (!clean) return 0;
  const matches = clean.match(/\d{2}:\d{2}:\d{2}[,.]\d{3}\s*-->\s*\d{2}:\d{2}:\d{2}[,.]\d{3}/g);
  return matches ? matches.length : 0;
}

export function extractTranscriptFromSrt(content: string): string {
  const clean = String(content || "").replace(/\r\n/g, "\n").replace(/\r/g, "\n").trim();
  if (!clean) return "";
  const lines = clean.split("\n");
  const textLines: string[] = [];
  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;
    if (line.toUpperCase() === "WEBVTT") continue;
    if (/^\d+$/.test(line)) continue;
    if (/^\d{2}:\d{2}:\d{2}[,.]\d{3}\s*-->\s*\d{2}:\d{2}:\d{2}[,.]\d{3}/.test(line)) continue;
    const stripped = line.replace(/<[^>]+>/g, "").trim();
    if (stripped) textLines.push(stripped);
  }
  return textLines.join("\n").replace(/\n{3,}/g, "\n\n").slice(0, 20000);
}
