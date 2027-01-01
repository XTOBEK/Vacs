# VACS E-Academy Private Lesson Videos

**CRITICAL SECURITY RULE:**
This GitHub repository (`XTOBEK/Vacs`) is **public**. **NEVER** commit `.mp4`, `.mov`, `.webm`, `.m4v`, or `.srt` lesson files into Git. Only `README.md` and `manifest.json` belong in this folder.

All paid E-Academy lesson videos live in **private Firebase Storage** and are served only through short-lived (5-minute) signed URLs generated server-side after enrollment and fee-status verification.

## Naming Pattern
- Video file: `level{level}-lesson{lesson}-{courseId}.mp4`
- Captions file: `level{level}-lesson{lesson}-{courseId}.srt`
- Private Firebase Storage path: `academy-videos/level{level}/{videoFile}`
- Private Captions path: `academy-videos/level{level}/{captionsFile}`

Example: former global Lesson 5 is now **Level 2 • Lesson 1** (`t2-mobility-falls`):
- `academy-videos/level2/level2-lesson1-t2-mobility-falls.mp4`
- `academy-videos/level2/level2-lesson1-t2-mobility-falls.srt`

## Phone-Friendly Upload Guide (Recommended — No Firebase Console Needed)
1. Extract `vacs-academy-videos-by-level.zip` on your Android phone (Files app).
2. Open `/admin/hm/videos` (Head Master Dashboard → **Lesson Videos**).
3. Find each lesson card (e.g., **Level 2 • Lesson 1 — t2-mobility-falls**).
4. Tap **Upload Video (.mp4)** and select the matching renamed file from the extracted folder.
5. Tap **Upload Captions (.srt)** and select the matching `.srt` file.
6. Tap **Preview** to confirm picture, audio, VACS watermark, and captions.
7. Tap **Approve & Publish** so enrolled, paid students for that level can stream it.

## Optional Firebase Console Upload Fallback
If you prefer uploading directly inside Firebase Console:
1. Open **Firebase Console → Storage → Files** for bucket `gen-lang-client-0959347471.firebasestorage.app`.
2. Create folders `academy-videos/level1`, `level2`, `level3`, `level4`.
3. Upload each `.mp4` and `.srt` to the exact `storagePath` listed in `manifest.json`.
4. **Do NOT create public download tokens or make the folder public.**
5. Return to `/admin/hm/videos`, tap **Sync from Storage / Mark Uploaded**, preview, and tap **Approve & Publish**.
