# Homework 1 verification report

Run date: 2026-12-17. Results below are from executed commands in the current workspace. User-reported Atlas verification is labeled separately.

## Passed

- `npm.cmd install --cache .\.npm-cache`: up to date; audit reported two critical findings.
- `npm.cmd run typecheck`: frontend and backend passed.
- `npm.cmd test`: backend: 12 passed, 3 integration tests skipped; frontend: 1 passed.
- `npm.cmd run build`: backend and frontend production builds passed.
- Video generator PowerShell parser check passed; no drawtext filter remains.
- `git check-ignore backend/.env .npm-cache` previously returned both ignored paths.

## Not verified / blocked

- User-provided earlier local Atlas diagnostic: `category=uri-structure code=valid authSource=admin`, `category=connected code=0`.
- Current compiled sanitized diagnostic printed valid URI structure but did not complete connection in this sandbox; it was stopped after it remained pending. The `tsx` diagnostic invocation also failed before running due Node `uv_os_get_passwd ... ENOMEM`.
- No MONGODB_TEST_URI was configured; 3 isolated database integration tests were skipped, not passed.
- `frontend/public/videos/` is empty. Winget package folder is inaccessible from the sandbox; FFmpeg/FFprobe generation and URL verification did not run. No media verification is claimed.
- No automated browser-driving dependency is installed. Browser autoplay, video rendering, keyboard navigation, responsive viewport and WCAG 2.2 AA checks remain manual/unverified.
- No live seed was run; the script correctly refuses to connect until required media files are present.

## Security

`npm audit` reports two critical MongoDB driver vulnerability aggregates through the MongoDB driver required by the installed Mongoose 8 dependency. npm proposes a major Mongoose 9 remediation; this project preserves Mongoose 8 and Express 5 and does not use `npm audit fix --force`. Findings remain unresolved.

## Known implementation risks

The voterHash token is client-controlled and not user authentication. Transaction semantics require a replica-set MongoDB deployment. API details are provisional pending teacher contract.

## Latest observation correction

The video directory now contains three nonempty MP4s and the Vite server served all three seed URLs as `video/mp4` with HTTP 200. FFprobe metadata was not inspectable in this sandbox. The seed process reached database connection but did not report a result; no successful seed is claimed. Current offline tests/typechecks/builds passed as detailed in `docs/HOMEWORK_1_TEST_REPORT.md`.

## Current network/media verification

`GET /api/health` returned `ok` locally. `GET /api/v2/reels?limit=1` timed out without an HTTP status, so data retrieval is not confirmed by this run. The user's earlier Atlas connection success is user-reported evidence. A safe compiled seed attempt did not finish; it may have partially updated matching synthetic fixture `videoUrl` fields, but its upsert never modifies IDs or endorsement counts.

Three existing video files matched the expected names and Vite served them as `video/mp4` with HTTP 200 and matching byte lengths. FFprobe could not be executed here, so do not claim codec/FPS/duration validation until running the generator locally.

## Updated local verification (2026-12-18)

### Prior user-run results

The user provided and the generated report contained PASS 13 / FAIL 6 / SKIPPED 1 / BLOCKED 1. Confirmed checks included: three existing clips passed FFprobe as H.264, 720x1280, yuv420p, 60 fps, 600 frames, 10 seconds; Atlas returned `category=connected code=0`; the development seed succeeded; frontend/backend unit tests, TypeScript checks, both production builds, `/api/health`, and `/api/v2/reels` passed. No MongoDB integration test result was included.

### Rerun after automation fixes

The latest Codex execution of `scripts/finish-homework-1.ps1` recorded PASS 12 / FAIL 2 / SKIPPED 3 / BLOCKED 3. It passed root unit tests, TypeScript checks, both builds, reuse of the expected API listener on port 4000, API health and reels requests, frontend production preview, and all three media URL range requests. The URL checks returned HTTP 206, `Content-Type: video/mp4`, the exact total size matching each local file, and readable response bytes.

FFmpeg/FFprobe could not be located from this sandbox process, so the current rerun did not re-probe or regenerate the three files. The earlier local FFprobe result supplied by the user remains the evidence for the stream metadata. The sanitized MongoDB diagnostic validated URI shape/authSource but did not complete its connection attempt in this sandbox, so the seed and isolated integration suite were skipped. No MongoDB record was modified by this rerun.

The isolated URI helper was corrected to load hoisted `dotenv`/Mongoose packages from the workspace root and read `backend/.env` without editing it. A synthetic `.env` self-test passed URL parsing, encoded password preservation, `authSource`/query preservation, and distinct test database naming. This does not substitute for the three live MongoDB integration tests.

Browser playback was skipped because no browser automation package/tool is installed. The user-facing browser launch was blocked in the Codex session; the preview and media HTTP/range checks themselves passed.

The audit remains unresolved. The installed tree is mongodb 6.20.0, mongoose 8.24.15 (declares mongodb `~6.20.0`), express 5.3.0. npm reports two critical package entries and no compatible automatic fix. See the advisory IDs and ranges in `AI_FAILURE_AUDIT.md`; no forced upgrade was applied.

## 2026-12-18 visible feed fixes

- Test run after changes: backend 16 passed / 3 skipped (the 3 skipped checks are the opt-in MongoDB integration tests because no isolated `MONGODB_TEST_URI` was supplied); frontend 4 passed.
- `npm.cmd run typecheck --cache .\.npm-cache`: backend and frontend passed.
- `npm.cmd run build --cache .\.npm-cache`: backend and frontend production builds passed.
- Live API read showed three seeded synthetic fixtures and the exact expected `/videos/*.mp4` paths. Each video URL returned HTTP 206, Content-Type `video/mp4`, and two readable range bytes from Vite. The valid existing video files were not regenerated.
- The application UI previously disabled endorsement controls for every synthetic record. This was a confirmed classification error: offline synthetic placeholders and database-backed synthetic fixtures were treated the same. They now have separate behavior.
- Added opt-in database test endorsements guarded by backend development mode plus explicit backend/frontend flags. Votes are in a separate collection and do not change community signatures/counts. Mocked API tests cover the feature gate, isolated create/count response, and duplicate-key 409 without calling community update methods.
- Added frontend URL resolution tests for root-relative video paths, absolute URLs, and malformed values. Added visible media errors and manual accessible controls while retaining observer playback/pause and source cleanup.
- Browser automation launch was blocked by the execution environment; browser decode/play state and responsive visual appearance are not claimed as verified. Actual MongoDB integration/persist-after-reload was not run because no isolated test database URI was supplied. Do not test against the application database.
- `.env.example` now documents both default-off flags. Actual `backend/.env` was not read into output or modified.
## Final rerun and isolated integration attempt — 2026-12-18

- Final `npm.cmd test --cache .\.npm-cache`: backend 16 passed; 4 database integration tests skipped because this final offline run did not set `MONGODB_TEST_URI`. Frontend 4 passed.
- `npm.cmd run typecheck --cache .\.npm-cache`: both workspaces passed.
- `npm.cmd run build --cache .\.npm-cache`: backend compilation and Vite production build passed.
- Live `GET /api/health`: status `ok`, service `himass-telemetry-api`, test-vote feature disabled. `GET /api/v2/reels` returned Sample A/B/C with the expected synthetic video paths. All three frontend URLs returned HTTP 206, `video/mp4`, and readable byte-range data. Frontend HTML returned HTTP 200 and the expected page title.
- An isolated test URI was derived in process memory from the existing URI with database name `lab5_integration_test`; credentials and URI were never printed. The database integration attempt timed out in MongoDB setup/cleanup hooks before assertions executed. The suite was not retried. No seed, application-database test vote, or community endorsement write was performed.
- Integration tests now use bounded MongoDB selection/connect timeouts and clean up only their isolated fixture. Added an integration assertion for persisted test-only vote count, concurrent duplicate 409, and unchanged community count; this new live case remains unverified until the isolated database is reachable.
- Automated browser launch was blocked by the environment command policy. Therefore video decoding/autoplay, snap interaction, and responsive visual layout were not verified in a browser. HTTP delivery and source-level playback lifecycle checks passed.
- The app's existing database credentials and three validated MP4 files were not modified. `npm audit` remains unresolved as described in `AI_FAILURE_AUDIT.md`.
## Runtime fix run — 2026-12-18

- `demo:hw1 -- --self-test` passed environment propagation, capability agreement, process ownership, and netstat PID parsing checks.
- Full demo command found and stopped a stale Lab 5 API by its local health fingerprint and reused the expected Vite dev server. No unrelated process was stopped.
- Fresh backend health showed protocol 1 and test feature enabled; Vite showed protocol 1, development true, and test flag true. MongoDB remained disconnected in this environment, so API/reels/test-vote readiness was blocked and test controls stayed disabled.
- Browser opening was blocked by the environment. No browser playback result is claimed.
- Final tests: backend 19 passed / 4 integration tests skipped; frontend 7 passed. TypeScript and both production builds passed.