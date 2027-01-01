# Prompt for Google AI Studio — Connect E-Academy Videos
Paste once. Founder has the 17 renamed MP4 files + captions + manifest.json in `vacs-academy-videos-by-level.zip`.

```text
VACS E-ACADEMY VIDEO INTEGRATION — CONNECT THE DOTS, ONE RUN, NO CLARIFYING QUESTIONS

Context: Visiting Angels Caregivers Solutions (VACS), strictly non-medical home care + E-Academy, repo XTOBEK/Vacs, React/Vite/Tailwind, Firebase Auth/Firestore/Storage, Vercel. Founder is mobile-first on Android with limited prompts. Preserve existing architecture. Exact file paths in your report. No secrets in code/docs/commits.

WHAT EXISTS
All 17 lesson videos are produced: AI-narrated, VACS logo watermark, burned-in captions, fitted 16:9 text. Naming keeps track per level: level{level}-lesson{lesson}-{courseId}.mp4. Example: former global Lesson 5 is now Level 2 Lesson 1.
Level 1: lesson1 t1-ethics-boundaries; lesson2 t1-hygiene-sanitation; lesson3 t1-dignity-privacy; lesson4 t1-nutrition-hydration.
Level 2: lesson1 t2-mobility-falls; lesson2 t2-personal-care-adls; lesson3 t2-wellness-logs; lesson4 t2-home-hazards-firstaid.
Level 3: lesson1 t3-dementia-cognitive; lesson2 t3-behavioral-deescalation; lesson3 t3-chronic-routine; lesson4 t3-family-handover.
Level 4: lesson1 t4-bedbound-skin; lesson2 t4-palliative-companion; lesson3 t4-emergency-triage; lesson4 t4-mentorship-audits; lesson5 t4-sbar-quality-documentation.
Each video has a matching .srt captions file with the same base name. A manifest.json maps globalOrder, level, lesson, courseId, title, videoFile, captionsFile, storagePath.

CRITICAL SECURITY RULE
The repo is public. NEVER commit MP4 lesson files to GitHub. Paid videos must live in private Firebase Storage at academy-videos/level{level}/{videoFile}, served only through short-lived signed URLs generated server-side after enrollment + fee-status verification. No public download links. No YouTube Unlisted as the protection layer.

TASKS
1. Create repo directory academy-videos/ containing only README.md and manifest.json (mapping above), explaining private-storage upload paths and naming. No MP4s in git; add *.mp4 under academy-videos/ to .gitignore if needed.
2. Extend the course model in src/lib/academyTieredCurriculum.ts (or current source of truth): level, lessonNumber, videoStoragePath, captionsStoragePath, videoDurationMins, videoStatus (missing/uploaded/approved), transcript. Populate all 17 courses from the manifest. Display lessons as "Level 2 • Lesson 1" everywhere students/HM see them; keep global order only for sequencing.
3. HM admin: per-course video status, upload/replace video + captions to Firebase Storage (phone-friendly), preview, approve/publish, missing-video report across all 17. HM fee-status remains READ-ONLY (paid|unpaid|partial); no billing/wallet/payroll mutation, no client records.
4. Student player: responsive 16:9 player, captions track, resume position, watch-progress tracking, mark lesson complete only after watch threshold + existing quiz/checklist rules, next-lesson navigation by level/lesson, branded missing-video fallback (never broken player), mobile data-saver note.
5. Access control server-side + Firestore/Storage rules: only enrolled students with required fee-status for that level can obtain a signed URL; staff/HM/RN/Super Admin per existing RBAC; signed URLs expire quickly; audit every signed-URL issuance (student, course, timestamp); student ID watermark overlay in player UI; negative tests: unpaid student cannot fetch another level's video, public user cannot list storage, HM cannot write billing.
6. Analytics: per-lesson starts, completion, drop-off point, quiz pass after video, visible to HM/Super Admin.
7. Tests: add/run tests for level/lesson mapping (Level 2 Lesson 1 = t2-mobility-falls), gating, signed-URL authorization, progress completion. Run build; report honestly.
8. Founder upload guide: exact phone steps to upload the 17 renamed MP4s + SRTs from the zip into Firebase Storage paths in the manifest, or through the new HM upload screen if you build it. Prefer HM upload screen so founder never touches Firebase console.

FINAL REPORT ONLY: changed files with exact paths; how each of the 17 videos maps to its course; security rules summary; test/build results; deployment status; 10-step Android manual test script; anything needing founder provisioning.
```
