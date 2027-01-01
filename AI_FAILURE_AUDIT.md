# AI Failure and Verification Audit

This log records observed development errors and verification outcomes. It does not claim checks that have not been run.

## Initial dependency installation

- The first assistant ran `npm.cmd install` using npm's default cache. It failed with `EPERM` while opening a temporary cache file under `C:\Users\ADMIN\AppData\Local\npm-cache`.
- The user reported successfully installing with `npm.cmd install --cache .\.npm-cache`: 192 packages added, 195 audited, and no recurrence of that EPERM error. These package counts are user-reported output.
- `.npm-cache/` is now ignored by Git.

## esbuild install script review

- Installed package reviewed: `esbuild@0.28.2`.
- Package script: `postinstall: node install.js`.
- The install helper selects the platform-specific optional esbuild binary and validates it. npm reported this script as awaiting explicit package approval. After reviewing the package metadata and helper, the script was approved specifically for `esbuild` using `npm install-scripts approve esbuild`; install-script protections were not globally disabled.

## Security audit

- `npm audit --cache .\.npm-cache` reported two critical aggregate findings involving MongoDB Node.js driver advisories. The installed tree was Mongoose `8.24.15` with MongoDB driver `6.20.0`.
- The reported fix suggestion would upgrade Mongoose to `9.14.2`, a major version change. No `npm audit fix --force` was run.
- An attempt to use an npm override for MongoDB `6.22.0` did not change the installed driver; `npm ls` continued to report `6.20.0` and an invalid override, and the audit still reports the findings. Security remediation therefore remains unresolved as of this log entry.

## Verification

- TypeScript checks, production builds, API requests, and browser/frontend connectivity have not yet been run in this continuation. Results will be appended after execution.

## Prompt 02 implementation and verification (2026-12-17)

- Added Mongoose Reel and AppealSignature models. Reel timestamps are enabled; AppealSignature has the requested unique compound index.
- Added read-only list/detail routes with Zod query/path validation and model/API tests.
- Added a guarded development seed script; fixture titles and descriptions identify all samples as synthetic and unverified.
- Added MONGODB_URI connection setup. Startup logs connection state or error class only, never the URI or database credentials. The server remains available for health checks if MongoDB is not configured.
- The frontend source is UTF-8 and its visible question-mark placeholder was replaced with the intended decorative glyph.
- `npm.cmd run typecheck`: passed for backend and frontend.
- `npm.cmd test --workspace backend`: passed, 2 test files and 5 tests.
- `npm.cmd run build --workspace backend`: passed.
- `npm.cmd run build --workspace frontend`: failed twice during Vite/esbuild config loading with `Cannot read directory "../..": Access is denied`; esbuild's binary reports version 0.28.2. This environment-level access failure remains unresolved.
- MongoDB Atlas integration could not be exercised because no Atlas URI was provided. The API test suite mocks database query methods and does not claim a live database test.
- `npm.cmd audit --cache .\\.npm-cache` still reports two critical findings in MongoDB driver 6.20.0 inherited from Mongoose 8.24.15. npm's suggested fix is now mongodb 7.10.1 (major relative to Mongoose 8's driver 6 range), while the prior report suggested Mongoose 9.14.2. A tested driver 6.22 override did not replace Mongoose's `~6.20.0` dependency; no force fix or major upgrade was applied. Findings remain unresolved.
## Additional implementation log

### Vertical feed and API integration

- Replaced the landing hero with a 100dvh scroll-snap feed, responsive player/stage controls, API loading/error/empty states, and AbortController cancellation.
- Video cards use IntersectionObserver (65% visibility threshold), guarded `play().catch()`, pause outside view, and disconnect/pause/source cleanup on unmount. 60 FPS capability is exposed in telemetry; no actual video files were supplied.
- Telemetry HUD shows FPS, vertical recoil degrees, and sync offset. CSS keyframe marquee respects `prefers-reduced-motion`.
- Synthetic demo preview is only available when the API is offline, uses explicitly labeled fixtures, and disables endorsements. No verified source data was supplied.

### Endorsement implementation

- Added `PATCH /api/v2/reels/:id/endorse` with Zod ID/body validation, session transaction, unique signature insert, atomic `$inc`, E11000-to-409 mapping, and missing reel 404 handling.
- Request body currently accepts a 64-hex `voterHash`; privacy/authentication semantics are provisional until the teacher's code contract is available. Production readiness requires reviewing that contract.

### Latest verification

- `npm.cmd run typecheck`: passed (backend and frontend).
- `npm.cmd run build --workspace backend`: passed.
- `npm.cmd test --workspace backend`: passed, 2 files / 5 tests (unit tests and mocked API tests; not MongoDB integration tests).
- `npm.cmd run build --workspace frontend`: failed at Vite/esbuild startup with `Cannot read directory "../..": Access is denied` while loading vite.config.ts. Frontend TypeScript compilation completed before Vite failed.
- `npm.cmd test --workspace frontend`: blocked by the same Vite/esbuild config startup error; no frontend test results are claimed.
- No Atlas connectivity attempts were made in this execution per user instruction. No real browser/video, keyboard audit, responsive-device, or Mongo transaction integration test was run.
- MongoDB driver audit findings remain unresolved under Mongoose 8; do not deploy publicly until resolved.

## Frontend verification and demo identity notes

Synthetic preview is gated by Vite's `import.meta.env.DEV`; it cannot activate in a production build. The demo records are labeled synthetic and preview endorsement controls are disabled. No 60fps video file or verified source media was supplied, so the demo uses a labeled placeholder rather than claiming to verify a video frame rate.

The current endorsement identity uses a random client-generated browser token stored in localStorage, sent as `voterHash`. It is a provisional deduplication aid only: users can clear/alter it and it does not authenticate a person. The server must not treat it as trustworthy identity or proof of unique human support. A stronger identity contract depends on the teacher's Slide 30 specification.

## Updated verification (2026-12-17)

- `npm.cmd run typecheck`: passed, frontend and backend.
- `npm.cmd test`: passed; backend 9 tests passed and 2 opt-in MongoDB integration tests skipped because `MONGODB_TEST_URI` is unset; frontend 1 filter unit test passed.
- `npm.cmd run build`: passed for backend and frontend after setting Vite `--configLoader runner` (avoids the sandbox's parent-directory access failure from default config bundling).
- MongoDB integration tests are prepared but not run; live connectivity, unique index creation, transaction rollback, and concurrency remain unverified here.
- `npm.cmd audit --cache .\\.npm-cache`: still reports 2 critical findings in MongoDB driver 6.20.0 used by Mongoose 8.19-compatible dependency range. npm suggests Mongoose 9.14.2 via breaking forced remediation. Mongoose 8 and Express 5 are preserved; no forced upgrade was run.
- Use `npm.cmd run diagnose-db --workspace backend` from project root for a sanitized local check. It reports only a diagnostic category and code; it never prints URI, host, username, password, or raw server messages.

## MongoDB Atlas code 8000 follow-up

- User-reported prior output was `category=server-rejected code=8000`; no URI or error message was shared. That older category did not distinguish auth failures. Updated classifier checks private server messages and nested causes in memory, classifies credential-related 8000 messages as `authentication-rejected`, and prints only category plus code. Other 8000 messages are labeled `atlas-server-rejected-auth-or-options`.
- Diagnostic inspects URI scheme/host presence, username/password presence, database path, percent-decoding validity, placeholders, and whether `authSource` is set (it displays only `admin`/`custom`/driver default). It does not print host or credentials.
- Added `scripts/setup-atlas-password.ps1`: hidden secure-string prompt, URI-encodes the password, sets authSource=admin while preserving other query options, and edits only the MONGODB_URI assignment in backend/.env. It rejects missing/duplicate or incomplete URI configuration without writing. It was not executed because that would require entering the user's password.
- `git check-ignore backend/.env` returned `backend/.env`.
- Latest checks after these changes: backend/frontend TypeScript passed; backend tests 12 passed, 2 integration tests skipped; backend and frontend production builds passed. No Atlas connection attempt was made in this run.
- If the updated diagnostic reports `authentication-rejected code=8000`, reset the database user's password in Atlas: **Security > Database Access > select the application database user > Edit > Edit Password**. Then run `.\scripts\setup-atlas-password.ps1` locally. Keep the user limited to its required database role. If it reports another category, use that sanitized code to correct the corresponding URI/config/network setting without weakening the IP access list.


### Atlas code 8000 task follow-up

The user supplied the actual prior sanitized diagnostic output `category=server-rejected code=8000`. This output alone does not prove whether credentials or an option were rejected. The classifier now uses server error name/code plus message patterns in memory to separate `authentication-rejected`, `database-authorization-rejected`, and generic code-8000 `atlas-server-rejected-auth-or-options`, while logging only category and code. URI parsing now checks scheme, authority credentials, database path, percent escapes, placeholders, and authSource without printing host/credentials. `authSource` absent in MongoDB URI defaults to `admin`; setup helper explicitly sets admin.

The masked interactive password helper's PowerShell parser check passed. It was not run because its expected effect requires entering/changing the user's Atlas password. `backend/.env` was not changed. `git check-ignore backend/.env` confirmed it remains ignored.

Latest actual offline verification: TypeScript checks passed; backend tests 12 passed and 2 opt-in DB tests skipped; frontend test 1 passed; backend and frontend builds passed. No Atlas connection attempt was made. If updated local output is `authentication-rejected code=8000`, manually reset the DB user's password in Atlas **Security > Database Access > Edit user > Edit Password**, then run the setup helper and diagnostic. If it is the generic category, verify the copied cluster URI/options and user's database role; do not broaden network access.

## PowerShell reserved-variable fix (user-reported runtime error)

- User reported Windows PowerShell `VariableNotWritable` at `$host` in `scripts/setup-atlas-password.ps1`. Root cause confirmed: `$Host` is a built-in read-only automatic variable; PowerShell variable names are case-insensitive.
- Renamed the parsed URI host capture to `$mongoHost` and updated URI construction. Added optional `-TargetEnvFile` to allow safe testing against a temporary file; the default remains `backend/.env`. No other automatic variable collisions are present; `$Matches` is intentionally read after regex matching and `$ErrorActionPreference` is intentionally set.
- Added and actually ran `scripts/test-atlas-password-setup.ps1` with a temporary env file and synthetic test value. Results: script execution passed; URI escaping passed; authSource normalization passed; unrelated environment variable preservation passed. The harness deletes its temporary env file in `finally`.
- `backend/.env` was not modified; `git check-ignore backend/.env` still returned `backend/.env`.
- After the fix, TypeScript checks passed, backend tests passed (12 passed, 2 opt-in DB tests skipped), and backend/frontend production builds passed.

## User-reported Atlas verification and final review

- User reported local PowerShell diagnostic output: `category=uri-structure code=valid authSource=admin` then `category=connected code=0`. Recorded as user-provided confirmation; no credentials were inspected or changed in this work.
- Reviewed Reel/AppealSignature validation and compound index. Improved development seed to use insert-only upserts (repeatable; no deletes). Guarded integration tests to require a dedicated test-named database and added transaction rollback coverage for a missing reel.
- Confirmed FFmpeg/ffprobe are unavailable. Chrome and Edge binaries exist, but browser-driving automation is not installed. Did not generate media or claim browser/accessibility/video playback verification.
- Ran local npm install with `.npm-cache`: up to date, audit reports 2 critical vulnerabilities. Mongoose 8 and Express 5 preserved; no `audit fix --force`.
- TypeScript checks passed. Backend tests: 12 passed, 3 opt-in MongoDB integration tests skipped because isolated `MONGODB_TEST_URI` was not configured. Frontend tests: 1 passed. Backend and frontend production builds passed.
- `git check-ignore backend/.env .npm-cache` confirmed both are ignored.

## Video/UI task update

- Confirmed `ffmpeg`, `ffprobe`, `gst-launch-1.0`, and `mkvmerge` are not installed. Chrome/Edge are present. I tested Chrome headless canvas/MediaRecorder generation for a synthetic WebM, but the browser process terminated in its GPU initialization (`GPU process isn't usable`) before any file was produced. No external encoder was downloaded or installed because that requires additional permission in this environment.
- Consequently, no demo video URLs were written to MongoDB or added to seed records. Existing API seed upserts remain non-destructive and do not reset endorsement counts. The current cards remain on the explicitly labeled video placeholder until valid media files exist.
- Improved presentation: compact display names for synthetic fixture records, a prominent synthetic/unverified badge, telemetry panel background over media, larger endorsement control, and page layout that leaves the feed as the only scrolling region while preserving vertical snap and responsive layout.
- No actual autoplay/frame-rate or browser accessibility run was possible. Existing observer autoplay remains muted and catches rejected `play()` calls; observer/video cleanup remains in place.
- Requested three synthetic 60fps videos and FFprobe verification remain blocked pending an approved encoder/tool or a functional browser media encoder environment.

## Latest user-requested video/UI work

- Probed local media commands: ffmpeg, ffprobe, GStreamer, and mkvmerge unavailable. Chrome and Edge exist.
- Tried installed Chrome headless Canvas capture/MediaRecorder generation. It exited with a GPU process initialization failure before generating files. No external tool was downloaded/installed, no video files exist, and no actual FPS measurement is claimed.
- Improved feed presentation with compact titles for synthetic seeded records, a conspicuous synthetic/unverified badge, telemetry HUD backing, larger endorsement button, and fixed viewport/flex layout so only the feed scrolls. Snap/observer/cleanup/play rejection logic preserved.
- No seed was run against Atlas; no database records or endorsement counts were modified.
- This turn's video URL verification, Atlas feed/endorsement integration, and browser WCAG/playback tests remain unperformed. The user's prior successful Atlas connectivity is user-reported evidence only.

## Video generation status (2026-12-17)

- Prepared `scripts/generate-synthetic-videos.ps1` to produce three watermarked animated 720x1280/60fps/H.264 MP4s and verify them with FFprobe.
- User reports installing FFmpeg/FFprobe via Winget. This environment sees the Winget package directory name, but sandbox filesystem permissions deny enumerating or executing its binaries outside the workspace. Direct `ffmpeg.exe`/`ffprobe.exe` lookup through PATH also fails. Winget itself cannot execute in this environment.
- No video files were generated; no FFprobe results or playable video URL checks are claimed. Do not run the seed until generation script passes and outputs are present.
- Seed updated to preflight all three assets before connecting. It updates only `videoUrl` on exact known synthetic title/source matches, uses upsert for missing demo records, and never changes IDs/counts/deletes. Actual seed update was not run.
- TypeScript checks and all available backend/frontend tests/builds passed after source changes. See README for local commands and the sandbox limitation.

## FFmpeg filter failure follow-up

- User reported local FFmpeg 9.1 execution failed at `Parsed_drawtext_1` with “Either text, a valid file, a timecode or text source must be provided.” This identified the second drawtext/frame-counter expression as the fragile part.
- Replaced the multi-drawtext expression with one quoted `text='SYNTHETIC DEMO'` watermark. Kept the moving drawbox/testsrc2 pattern, passed the entire `-vf` filter as one element in an explicit PowerShell argument array, and removed the frame-counter expression.
- Encodes now target a `.partial.mp4`; FFprobe validates codec, pixel format, 720x1280, 60/1 fps, 600 frames and approximately 10s before moving the verified output into its final name. Errors remove only the partial output and preserve any prior verified final file.
- Verified seed filenames match the three output names. Existing matching synthetic documents update only `videoUrl`; IDs/counts are untouched and genuine records do not match the exact fixture title/source selector.
- PowerShell parser check passed. Execution in this sandbox is still blocked because the Winget FFmpeg package directory is denied by filesystem sandbox permissions; no videos were generated and no FFprobe success is claimed. The user reported both tools available locally.
- Current actual checks: TypeScript passed; backend tests 12 passed and 3 integration tests skipped; frontend test 1 passed; backend/frontend builds passed.

## Watermark overlay generator correction

- User reported local FFmpeg 9.1 still failed at the second `drawtext` filter. Replaced all FFmpeg text filters with a watermark PNG generated in PowerShell using the built-in `System.Drawing` library, then overlay it as a looping still image with a simple FFmpeg `overlay` graph. The animated base is `testsrc2`; there is no drawtext use.
- FFmpeg receives explicit argument arrays. Each output is encoded to a partial MP4 and only replaces the final video after FFprobe validates H.264, 720x1280, yuv420p, 60/1 fps, 600 frames, ~10 seconds, and nonzero size. Catch/finally remove partial and watermark temp files; existing final videos are preserved on failure.
- Seed checks all referenced files exist and are nonzero before connecting, then only updates exact synthetic fixture matches. It does not modify IDs/counts or delete records.
- Script parsed successfully and has no drawtext references. User-reported Winget FFmpeg binaries remain inaccessible from this sandbox; FFmpeg/FFprobe execution could not be repeated here. No video files or FFprobe results are claimed.
- Actual project checks after these edits: TypeScript passed; backend 12 passed / 3 integration skipped; frontend 1 passed; both production builds passed.

## Latest master-review results (2026-12-17, supersedes earlier empty-media note)

- Found three existing nonempty MP4 files matching the exact seed paths: `himass-synthetic-60fps.mp4` (2,602,904 bytes), `tanvuu-synthetic-60fps.mp4` (2,595,508 bytes), `stage-synthetic-60fps.mp4` (2,604,215 bytes). MP4 `ftyp` signatures were observed.
- Vite served all three URLs successfully with HTTP 200, `video/mp4`, and matching content lengths. These checks establish served files, not codec/FPS/duration. FFprobe remains inaccessible from this sandbox, so no stream metadata is claimed.
- Generator now probes/preserves already valid files before regeneration, uses PNG/System.Drawing plus a simple overlay (no drawtext), and retains temporary-output validation.
- Seed and diagnostic scripts now compile with `tsc` then use Node, avoiding the sandbox's tsx `uv_os_get_passwd ... ENOMEM` startup failure. Seed errors log only sanitized category/code and connection selection is configured for 8 seconds.
- One compiled seed attempt passed asset preflight and printed `Connecting to the configured development database...`, but no result appeared after more than 25 seconds; it was interrupted. A compiled diagnostic printed valid URI structure/authSource but similarly did not complete the connection. No seed success or current live DB connectivity is claimed. The user's earlier local success remains user-reported.
- Verification: npm install up to date; TS passed; backend 12 passed/3 integration skipped; frontend 1 passed; both production builds passed; video generator parser passed.
- The source review found the official KRAFTON/PUBG notice dated 2026-09-23. It states the publisher's own investigation and sanctions and acknowledges operational responsibility; this is attributed to the publisher and is not treated as independent raw telemetry. No real game recordings or telemetry have been added. Official source: https://www.pubg.com/vi/news/11155?category=notice. Secondary timeline source: https://e.vnexpress.net/news/sports/other-sports/vietnam-s-pubg-players-himass-tanvuu-banned-for-life-over-korean-gamer-s-stream-sniping-accusation-5124104.html.
- `npm audit` still reports two critical MongoDB driver findings; no force fix, major upgrade, deploy, or commit.

### Final execution update (same workspace)

- Current local files were found at all three expected filenames, with nonzero sizes and MP4 `ftyp` signatures. Vite served each video path with HTTP 200, `video/mp4`, and the matching Content-Length. These checks do not prove H.264/FPS/duration; FFprobe remains blocked by sandbox access to the Winget install.
- Local `GET /api/health` returned `ok`. Local `GET /api/v2/reels?limit=1` did not return within five seconds (PowerShell `WebException` without HTTP status), so database-backed reads are not verified here.
- Running the compiled seed after asset preflight printed only “Connecting to the configured development database...” and was interrupted after more than 25 seconds without a result. Its safe videoUrl-only upsert could have applied partially if a connection was established; it never changes existing counts/IDs or genuine records. Do not treat this as a successful seed.
- Direct `tsx` invocation fails before script execution in this environment with `uv_os_get_passwd ... ENOMEM`. Seed and diagnosis npm scripts now compile with TypeScript and invoke Node directly. The compiled DB operation still stalls due environment connectivity.
- Hardened integration-test guard rejects production/live/main/application-like database names and the same DB name as MONGODB_URI. No integration test used application DB.
- Final verification: TypeScript pass; 12 backend tests pass, 3 integration tests skipped; 1 frontend test pass; backend/frontend builds pass. npm audit still has two critical findings.

## Local automation run â€” 2026-12-18 00:12:50 +07:00

Actual failures and blocked checks from `scripts/finish-homework-1.ps1` (sanitized):
- Automation script [FAIL]: Unexpected script-level failure; sensitive/native output was suppressed.


## Local automation run â€” 2026-12-18 00:13:12 +07:00

Actual failures and blocked checks from `scripts/finish-homework-1.ps1` (sanitized):
- Automation script [FAIL]: Unexpected MethodInvocationException at script line 88; message and native output were suppressed.

### Automation script authoring fixes — 2026-12-18

The safe synthetic self-test exposed and verified defects in the first `scripts/finish-homework-1.ps1` implementation: its redirected-output files were read while still open, and its initial JSON-array assertion assumed PowerShell 7 enumeration behavior. Native stdout/stderr are now captured in process memory (so a derived URI is never written to disk), and the argument round-trip compares JSON text, which passed on Windows PowerShell. Review also caught Node helper argument indexing and workspace-hoisted module lookup errors; helpers now use the correct argv positions and root `node_modules`, while reading `backend/.env` without writing it. The final synthetic self-test covers quoting, reserved variable names, dotenv parsing, URI option preservation, password URL encoding, distinct test database naming, and `fixAvailable=false` rendering using synthetic inputs. Actual final checks: Windows PowerShell parser passed; `powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\finish-homework-1.ps1 -SelfTest` passed Node/npm CLI execution and all synthetic self-tests. The full database integration workflow could not run in this sandbox.


## Local automation run â€” 2026-12-18 00:13:27 +07:00

Actual failures and blocked checks from `scripts/finish-homework-1.ps1` (sanitized):
- Automation script [FAIL]: Unexpected MethodInvocationException at script line 88; message and native output were suppressed.


## Local automation run â€” 2026-12-18 00:29:32 +07:00

Actual failures and blocked checks from `scripts/finish-homework-1.ps1` (sanitized):
- MongoDB test database isolation [BLOCKED]: Could not derive a separate test URI from backend environment configuration.
- npm audit [FAIL]: 2 finding(s): 2 critical, 0 high, 0 moderate, 0 low. Packages: mongodb:critical, mongoose:critical. Review the local `npm audit` output for advisory details.
- Application startup [FAIL]: A backend or frontend process exited during startup; local HTTP checks will determine which services responded.
- Frontend preview [FAIL]: Frontend preview did not respond.
- Video URL himass-synthetic-60fps.mp4 [FAIL]: Video URL request failed.
- Video URL tanvuu-synthetic-60fps.mp4 [FAIL]: Video URL request failed.
- Video URL stage-synthetic-60fps.mp4 [FAIL]: Video URL request failed.


## Local automation run â€” 2026-12-18 00:45:17 +07:00

Actual failures and blocked checks from `scripts/finish-homework-1.ps1` (sanitized):
- FFmpeg/FFprobe discovery [BLOCKED]: FFmpeg or FFprobe was not found in PATH or common local install folders.
- Synthetic video verification [BLOCKED]: FFprobe unavailable; media validation and any media-dependent seeding are skipped.
- MongoDB connectivity [FAIL]: Diagnostic failed or timed out without a safe category; database-dependent operations skipped.
- npm audit [FAIL]: 2 finding(s): 2 critical, 0 high, 0 moderate, 0 low. Packages: mongodb:critical, mongoose:critical. Advisory IDs/ranges: GHSA-qmhq-mh7j-xr7c:critical range=>=3.3.3 <7.8.0; GHSA-77w5-j825-v4qm:high range=>=6.11.0 <6.22.0; GHSA-c5cf-gf4q-92vj:moderate range=>=6.7.0 <7.9.0.
- Frontend startup [FAIL]: PID 7596 exited with code ; startup log=no-known-startup-marker.
- Frontend preview [FAIL]: Expected frontend page did not become ready.
- Video URL himass-synthetic-60fps.mp4 [FAIL]: Video URL request failed or returned no readable media bytes.
- Video URL tanvuu-synthetic-60fps.mp4 [FAIL]: Video URL request failed or returned no readable media bytes.
- Video URL stage-synthetic-60fps.mp4 [FAIL]: Video URL request failed or returned no readable media bytes.


## Local automation run â€” 2026-12-18 00:52:57 +07:00

Actual failures and blocked checks from `scripts/finish-homework-1.ps1` (sanitized):
- FFmpeg/FFprobe discovery [BLOCKED]: FFmpeg or FFprobe was not found in PATH or common local install folders.
- Synthetic video verification [BLOCKED]: FFprobe unavailable; media validation and any media-dependent seeding are skipped.
- MongoDB connectivity [FAIL]: Diagnostic failed or timed out without a safe category; database-dependent operations skipped.
- npm audit [FAIL]: 2 finding(s): 2 critical, 0 high, 0 moderate, 0 low. Packages: mongodb:critical, mongoose:critical. Installed tree: mongodb 6.20.0, mongoose 8.24.15 (mongodb range ~6.20.0), express 5.3.0. Advisory IDs/ranges: GHSA-qmhq-mh7j-xr7c:critical range=>=3.3.3 <7.8.0; GHSA-77w5-j825-v4qm:high range=>=6.11.0 <6.22.0; GHSA-c5cf-gf4q-92vj:moderate range=>=6.7.0 <7.9.0.
- Open browser [BLOCKED]: Could not launch the default browser from this session.

## Homework 1 acceptance fixes and latest evidence — 2026-12-18

### Startup and media URL failures

- Inspected the failed local-run artifacts using sanitized markers. The backend log contained both `API listening` and `MongoDB connected`. The frontend stderr contained `Missing script: preview`; `frontend/package.json` has no `preview` script. A later check found matching API PID 13072 on port 4000 and reused it. The old report did not capture the exact listener PID at the time of its failure, so that run's child-process ownership cannot be reconstructed. The updated runner inspects listener PID/process name, reuses only a matching healthy API/frontend, and never stops a listener.
- Fixed frontend startup by invoking the workspace-local `node_modules/vite/bin/vite.js preview` directly with cwd=`frontend/`, port 5173, strict-port behavior, and `--configLoader runner`. Vite's default esbuild config loader produced the observed `Cannot read directory "../..": Access is denied` error in this sandbox. A direct Vite runner-mode preview returned the expected app title with HTTP 200; the final automation rerun also reported frontend startup/readiness PASS.
- Windows PowerShell 5.1 rejected `Invoke-WebRequest -Headers @{ Range = ... }` because `Range` is a restricted header. Replaced that path with `HttpWebRequest.AddRange(0,1)` and read only the first two response bytes. The final rerun verified all three existing MP4s as HTTP 206, `video/mp4`, matching total size, and readable bytes. It did not regenerate any video.
- The latest automation rerun result was PASS 12 / FAIL 2 / SKIPPED 3 / BLOCKED 3. Root unit tests, TypeScript checks, both production builds, health/reels, Vite preview, and all three media URLs passed. The audit and MongoDB connection were FAIL; video metadata and seed were blocked/skipped because FFprobe was unavailable and MongoDB connection did not finish. Browser launch was blocked and browser playback skipped because automation tooling is absent.
- The user's earlier local verification (reported before this rerun) remains separately recorded: PASS 13 / FAIL 6 / SKIPPED 1 / BLOCKED 1, including FFprobe metadata for all three clips, MongoDB connection, development seed, tests/builds, and API health/reels. These user-local results were not reproduced by this sandbox execution.

### Isolated MongoDB test configuration

The original URI-derivation helper tried to require `dotenv` and `mongoose` from `backend/node_modules`, but this npm workspace hoists packages at the project root. It now resolves modules under the workspace root, loads `backend/.env` with dotenv's normal environment precedence, parses the effective `MONGODB_URI` in Node, changes only the URI pathname to a random `lab5_integration_test_*` database, and preserves its encoded credentials and query options. The URI is captured only in process memory, passed only through the child environment, and never printed or written to a temp file. A synthetic env-file test passed module lookup, URL parsing, encoded password preservation, authSource/options preservation, and distinct test-name checks. The real DB preflight and integration tests still did not run in this sandbox because the sanitized connection attempt timed out after URI structure validation; the user's earlier local connection success is separate evidence.

The test preflight writes and aborts a unique synthetic marker in the derived database, verifies transaction rollback and permissions, then removes only its randomly named collection. Integration cleanup touches only its uniquely created synthetic reel/signatures. No destructive database operation targets the application URI.

### Audit findings (actual npm audit and installed lock tree)

`npm audit` returned 2 critical package entries: `mongodb` and the transitive `mongoose` aggregate. The installed tree is mongodb 6.20.0, mongoose 8.24.15 (declared driver range `~6.20.0`), and express 5.3.0. Advisory detail returned by the same audit payload:

- [GHSA-qmhq-mh7j-xr7c / CVE-2026-126837](https://github.com/advisories/GHSA-qmhq-mh7j-xr7c): critical MongoDB SRV target validation issue; affected `<7.8.0`, patched in 7.8.0. The advisory describes the issue for `mongodb+srv://` and says ordinary `mongodb://` host-list connections are not impacted. The project's configured Atlas URI is SRV. Driver 7.8.0 is outside Mongoose 8's declared v6 driver range.
- [GHSA-77w5-j825-v4qm / CVE-2026-119179](https://github.com/advisories/GHSA-77w5-j825-v4qm): high, driver 6.11.0–<6.22.0; fixed at 6.22.0 for v6. The described data mix-up requires use of the experimental `timeoutMS` option; this application does not set it. Mongoose declares `~6.20.0`, which excludes 6.22.0.
- [GHSA-c5cf-gf4q-92vj / CVE-2026-126835](https://github.com/advisories/GHSA-c5cf-gf4q-92vj): moderate, driver 6.7.0–<7.9.0; fixed at 7.9.0. The described token exposure requires OIDC callback configuration combined with `ENVIRONMENT`; the application uses neither callback configuration nor OIDC.

The two npm critical entries are one critical MongoDB advisory plus Mongoose's inherited critical aggregate, not two distinct critical GHSA records. npm reports `fixAvailable: false` for the installed tree. A patched driver for the critical SRV issue requires MongoDB Node driver 7.8.0; the required Mongoose 8 line declares MongoDB driver `~6.20.0`. No compatible version satisfying that dependency range fixes the critical SRV finding. Preserved Mongoose 8 and Express 5; did not use `npm audit fix --force` or apply a speculative override. The two critical package entries remain unresolved, and public deployment remains blocked.

### Additional observed tooling failures

- One exploratory `npm view` invocation accidentally omitted the workspace cache flag and hit the reported `EPERM` under the user's global npm cache. The automation now passes `--cache .npm-cache` to npm operations. The advisory/installed-version evidence was collected from the successful workspace audit output and lock tree; no global cache files were modified by the project script.
- One earlier standalone `npm audit --json` investigation also omitted `--cache`; it completed, but npm's default cache is outside the workspace and its cache-write impact cannot be established from the command output. All later verification-script npm commands use the ignored workspace-local `.npm-cache`.
- `npm audit` exits nonzero because findings remain. This is recorded as a security FAIL, not hidden or treated as a successful audit.


## Local automation run â€” 2026-12-18 01:04:14 +07:00

Actual failures and blocked checks from `scripts/finish-homework-1.ps1` (sanitized):
- npm audit [FAIL]: 2 finding(s): 2 critical, 0 high, 0 moderate, 0 low. Packages: mongodb:critical, mongoose:critical. Installed tree: mongodb 6.20.0, mongoose 8.24.15 (mongodb range ~6.20.0), express 5.3.0. Advisory IDs/ranges: GHSA-qmhq-mh7j-xr7c:critical range=>=3.3.3 <7.8.0; GHSA-77w5-j825-v4qm:high range=>=6.11.0 <6.22.0; GHSA-c5cf-gf4q-92vj:moderate range=>=6.7.0 <7.9.0.


## Visible feed and isolated synthetic-vote correction (2026-12-18)

- Confirmed by live GET response: seeded synthetic Sample A/B/C records use `/videos/himass-synthetic-60fps.mp4`, `/videos/tanvuu-synthetic-60fps.mp4`, and `/videos/stage-synthetic-60fps.mp4`. Confirmed Vite range responses were HTTP 206 `video/mp4` with bytes readable. No media regeneration occurred.
- Source review found two UI causes: seeded paths were passed through without explicit frontend-origin resolution, and a shared `isSynthetic` branch disabled the real endorsement button for all synthetic records, not just offline preview cards. The frontend now normalizes relative URLs to the frontend origin, reports `video` load/autoplay errors, provides manual accessible play/pause buttons, and keeps IntersectionObserver autoplay/pause/cleanup.
- Added a separate local-only test endorsement feature for database-backed synthetic fixture records. Both a backend development flag and Vite development flag must be explicitly true. The endpoint verifies the record is synthetic and writes only `synthetic_test_endorsements`, with a unique compound index; it does not write AppealSignature or increment Reel.endorseCount. Duplicate keys return 409. Offline preview remains disabled, and the UI explicitly labels test counts as not community support. Backend/frontend production gating prevents enabling this feature in production.
- Actual tests: backend 16 passed, 3 opt-in MongoDB integration tests skipped; frontend 4 passed. TypeScript and both production builds passed. Live HTTP delivery checks passed for all three video URLs.
- Browser playback could not be observed in this execution because isolated browser automation launch was rejected by the environment. MongoDB test-vote persistence, duplicate behavior against Atlas, and transaction integration remain unverified here; no write was sent to the configured application database.
- The browser voter hash is still client-generated and can be changed or cleared. It only deduplicates a browser token and is not authenticated identity or proof of human support.
### Final visible-feed verification and tool failures — 2026-12-18

- A first isolated-test URI derivation used an inline Node command through Windows PowerShell. PowerShell's native argument quoting removed embedded JavaScript string quotes, causing a Node syntax error. No URI was output. Replaced the inline command with a temporary helper under ignored `.local-verification/`; it derived the distinct test URI in memory without printing it.
- The resulting isolated MongoDB integration attempt timed out in Vitest setup/cleanup hooks before assertions. The integration tests now bound server selection/connect to 7 seconds and hook cleanup to 9 seconds. The live test-vote persistence/concurrency case remains unverified; it was not redirected to the application database. Final offline test run skipped all four integration cases.
- An `Invoke-WebRequest` frontend check threw a Windows PowerShell null-reference before returning a response. Replaced it with `HttpWebRequest`, which returned HTTP 200 and the expected frontend title. All three media range checks also returned 206 `video/mp4` with readable bytes.
- A headless Chrome automation launch was blocked by environment command policy. No playback/decode state is claimed. No MP4s, database credentials, or application records were changed by this continuation.
- Final actual checks: 16 backend tests passed and 4 DB tests skipped; 4 frontend tests passed; backend/frontend typechecks passed; backend/frontend production builds passed. `/api/health` returned `ok`, `/api/v2/reels` returned the three expected demo paths, and Vite served all three videos.
## Playback lifecycle and demo runner correction (2026-12-18)

- Source inspection found that `FeedCard` cleanup removed the `<video src>` and called `load()`. React StrictMode re-runs effects after its development-only cleanup; the second observer could therefore attach to a video element whose source had been removed. Effect setup now explicitly reapplies the normalized source, `muted`, `defaultMuted`, and `playsInline` before observing. Cleanup still pauses, disconnects, removes the source, and reloads to release resources. Added a regression test simulating setup, StrictMode cleanup, and remount.
- Playback failures now distinguish `NotAllowedError` (autoplay/user gesture), `AbortError` (expected pause/cleanup race and suppressed), `NotSupportedError` (codec/source issue), and generic failure. Successful `play`/`canplay` clears errors. Media element error codes identify network, decode, and unsupported-source issues. Error placement is below the manual control.
- The local test-mode UI now requires agreement from four sources: Vite development mode, the frontend env flag, a Vite dev-only capability endpoint, and backend health. This detects an old production preview (which lacks the dev capability) and mismatched flags. Backend startup now validates mode/boolean strings with Zod and health exposes only a boolean MongoDB-connected state.
- Added root `demo:hw1` runner. It configures flags in memory, checks ports, verifies services and DB/API readiness, starts correct local entrypoints, opens the browser, and stops only stale listener PIDs whose command line confirms the exact workspace service. Unknown listeners are reported and left untouched. `--self-test` checks synthetic environment propagation and conservative ownership detection.
- Verification outcomes will be appended after running the safe self-test, unit tests, type checks, builds, and the local demo workflow. No credentials or video assets have been changed.
## Runtime issue follow-up — 2026-12-18

- StrictMode cleanup removed the `<video>` source before the second effect setup. Setup now restores the source and muted/defaultMuted/playsInline properties before observing. Unit coverage simulates cleanup/remount. AbortError is treated as a cleanup race; autoplay denial, unsupported media, and other playback failures are distinguished. Success clears the error.
- A frontend lifecycle test initially expected two `load()` calls; StrictMode setup/cleanup/remount correctly calls it three times. Corrected the assertion.
- React TypeScript does not expose `defaultMuted` as a JSX attribute. The property is now set on the DOM element by the lifecycle helper; final typecheck passes.
- `tsx watch` reproduced `uv_os_get_passwd ... ENOMEM`; the demo runner compiles with local `tsc` and starts the backend with Node instead.
- A 127.0.0.1-only port probe missed a listener on 0.0.0.0. Windows checks now parse netstat output, ignore PID 0, and require either the app health fingerprint or exact workspace process command before stopping a stale server. Unknown listeners are never stopped.
- Actual flag trace: Vite and fresh API health both reported test mode enabled. MongoDB remained disconnected here, so the UI correctly disabled test votes. Browser opening was blocked; playback is unverified.
- Final results: backend 19 passed / 4 MongoDB integration tests skipped; frontend 7 passed; typechecks/builds passed. No database records, credentials, endorsement counts, or MP4 files changed.
## Homework contracts follow-up — 2027-01-01

- Added the semantic `EvidencePostCard`, optimistic remote-post insertion with rollback, the separately labeled Man Dan FC simulated dashboard, Sentry browser tracing, and actual `web-vitals` callbacks. No live sports feed, Sentry DSN, Firebase project, R2 account, MongoDB test database, or Pusher credentials were supplied.
- Changed the R2 presigned PUT TTL to 3600 seconds and added an AWS SDK presigner assertion for `X-Amz-Expires=3600`. This contract returns an R2 upload URL and required signed headers; Cloudinary signature fields are not returned because Cloudinary is not configured.
- Reworked MCP tools to exact required names. `audit_wcag_route` launches Playwright Chromium and obtains `locator.ariaSnapshot()`; the `page.accessibility.snapshot()` API is not used. MCP 2.6 user elicitation approves an exact file and SHA-256 patch hash. The approval state is HMAC-protected, expires in five minutes, rejects stale originals, and is restricted to regular source files in workspace source roots.
- Checked installed OpenAI Agents SDK 0.25.0 declarations. It does not export `ToolLoopAgent` or `isStepCount`; used its supported `Agent` + `run({ maxTurns: 15 })` API and a 15-call guard. The Gemini integration remains available and excludes mutating tools.
- `npm ci --cache .npm-cache`: **passed**, 577 packages added. `npm run typecheck`: **passed**. `npm run lint`: **passed**. `npm test`: **passed** with backend 28 passed / 4 isolated MongoDB tests skipped, frontend 17 passed, MCP 19 passed / 1 browser-dependent test skipped. `npm run build`: **passed**. `npm run check:secrets`: **passed**, 98 files scanned and 0 findings.
- Playwright E2E was attempted but could not launch because the Chromium executable is absent at `C:\Users\ADMIN\AppData\Local\ms-playwright\chromium_headless_shell-1260\chrome-headless-shell-win64\chrome-headless-shell.exe`. The browser download command did not complete in this environment. Therefore browser-console warnings, the new dashboard E2E case, and actual route ARIA snapshot execution remain unverified locally.
- Lighthouse was not run because no Chrome/Chromium executable is available. No Lighthouse score or measured LCP/INP/CLS performance result is claimed. Sentry and Web Vitals wiring passed TypeScript, unit tests, and the production bundle build only.
- `npm audit --omit=dev --cache .npm-cache`: **failed** with 7 findings (4 low, 1 high, 2 critical package entries). Critical MongoDB/Mongoose remediation requires a Mongoose major upgrade; the OpenAI Agents dependency also has a high `tar` advisory. `npm ci` reported 9 total findings (4 low, 2 moderate, 1 high, 2 critical). No forced upgrade was applied.
- Remote branch names and current heads were read through the GitHub connector: sprint-1 `9f2d16b481c467478f00fae4e06fbaeffff20b8c`, sprint-2 `43cea12a4d93cff03e8dd126af796b0f29633fca`, sprint-3 `235a5429850ade299a1979816a011b2acb33570a`. Git fetch could not update local refs because `.git/FETCH_HEAD` is not writable; `git ls-remote` failed because Git credential acquisition returned `SEC_E_NO_CREDENTIALS`. GitHub Actions lookup for commit `235a542` returned no workflow runs. No commit, push, deployment, or CI result is claimed.

### Compatible dependency audit follow-up — 2027-01-01

`npm audit fix --cache .npm-cache` applied the available semver-compatible updates to `minimatch` and `@isaacs/nonrecursive-glob-match`. The remaining production audit is 7 entries (4 low, 1 high, 2 critical), including the Mongoose/MongoDB driver chain and `tar` pinned through OpenAI Agents SDK 0.25.0. The required remaining remediations cross major-version boundaries; none were forced. A clean `npm ci` was rerun after the lockfile update.

Final verification correction (2027-01-01): MCP tests finished with 20 passed / 1 browser-dependent skipped; the secret scanner checked 99 files / 0 findings; the final workspace production build exited successfully. Playwright E2E could not launch without Chromium, and Lighthouse was not run.

## Latest local verification — 2027-01-01

- Clean `npm ci --cache .npm-cache`: passed, 582 packages added. Compatible semver audit updates remain; the 2 critical Mongoose/MongoDB findings require a separately approved Mongoose 9 migration.
- TypeScript and ESLint: passed. Vitest: backend 28 passed / 4 isolated MongoDB tests skipped; frontend 17 passed; MCP 23 passed with cached Chromium. Aggregate: 68 passed, 0 failed, 4 skipped (all MongoDB integration tests).
- Playwright E2E: 4/4 passed. The test captures every browser console warning/error and page error; none occurred. Node emitted a `NO_COLOR`/`FORCE_COLOR` environment warning, unrelated to the frontend page.
- Lighthouse: 100/100 accessibility on the running production preview. HTML/JSON reports remain local as generated verification artifacts and are excluded from source commits.
- The real MCP Chromium route audit passed using the existing Chromium 1254 cache. Playwright's pinned revision 1260 could not be installed in this environment.
- Existing remote branch history was inspected. `sprint-1` and `sprint-2` have no Actions runs. Sprint-3 runs 50836024170 and 50836013481 passed install, typecheck, lint, tests, build, Playwright, MCP and secret-scan steps, then failed on the npm audit gate. The new local changes have no remote run because `.git` is read-only and Git credentials are unavailable to the Git CLI.
- The Vercel AI SDK 6.0.356 `ToolLoopAgent` is now used with an exact 15-step bound. SDK 6 calls its helper `stepCountIs`; the local `isStepCount` name aliases that helper. SDK 7 exports `isStepCount` but requires Node 22, while the instructor workflow specifies Node 20. Gemini remains available and read-only; agent mutation is gated by an external human approval callback plus server-side MCP elicitation.

## Branch readiness and Mongoose 8 advisory (2027-01-01)

- Kept the instructor-required Mongoose 8. Registry metadata confirms 8.24.15 is the latest Mongoose 8 and it pins MongoDB driver `~6.20.0`. The critical MongoDB SRV validation fix begins at driver 7.8.0, outside that range. An override would be unsupported, so the two audit entries cannot be resolved safely while preserving Mongoose 8. The CI audit gate remains enabled and must remain red until an approved major migration or compatible upstream fix exists.
- Remote branch file checks found sprint-1 missing both the current EvidencePostCard and backend media route; sprint-2 has the media route but lacks the MCP server; sprint-3 has the full workspace/workflow but lacks the Man Dan dashboard. The local changes have not been independently applied or run on these remote branches.
- Working tree changes are saved locally. Git status contains 22 tracked modifications and new local deliverables/source files; `.npm-cache`, `node_modules`, and `.env` remain ignored. The user-owned `lab6-final-fix.code-workspace` is not part of the submission change set.
- Safe integration is a regular merge into each existing sprint branch, preserving branch heads and history. Do not force-push; after access is restored, merge the reviewed final integration commit into each branch and push fast-forward updates.
