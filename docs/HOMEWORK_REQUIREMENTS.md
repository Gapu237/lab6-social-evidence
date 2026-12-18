# Homework 1 requirements status

- [x] React + Vite + TypeScript + CSS frontend; ports 5173/4000.
- [x] Express 5 + TypeScript backend and `GET /api/health`.
- [x] Mongoose 8 connection reads `MONGODB_URI`; connection errors do not log the URI or credentials.
- [x] Reel and AppealSignature schemas with validation, timestamps, and unique `{ reelId: 1, voterHash: 1 }` index.
- [x] `GET /api/v2/reels` and `GET /api/v2/reels/:id`; list query and path ID use Zod.
- [x] Development seed creates explicitly labeled synthetic fixtures only.
- [x] Frontend shows API health connectivity; source is UTF-8.
- [x] `.env.example` and Windows Atlas instructions in README.
- [ ] Security audit: MongoDB driver advisories remain under Mongoose 8. See `AI_FAILURE_AUDIT.md`.

API response shapes are provisional pending the teacher's code contract. Endorsement routes are implemented; WebMCP and real-time chat remain deferred. No evidence, ban timelines, or measurements are presented as factual.

## Prompt 02 implementation

- Added vertical snap feed, IntersectionObserver playback lifecycle, filtered selectors, telemetry overlay and reduced-motion CSS marquee.
- Added API PATCH endorsement transaction: signature insert + atomic counter increment, unique-index duplicate mapped to 409. Body/hash format and API response remain provisional pending teacher contract.
- Development preview fixtures are labeled synthetic/unverified; endorsements disabled for preview. No source material or authentic video was supplied.
- Quality gaps: frontend Vitest and production build cannot start because esbuild reports parent-directory access denied at Vite config loading. Backend typecheck/build and existing backend tests pass. Live Atlas and transaction integration checks were not run.

## Review update

- Frontend source was reviewed for all requested feed, telemetry, filter, cancellation, accessibility, and responsive behaviors. It uses an IntersectionObserver threshold, guarded play promise, outside-view pause, cleanup, stable reel `_id` keys, semantic filter buttons/selects, endorsement button `aria-pressed`, and reduced-motion CSS.
- Frontend build/test scripts now use Vite `--configLoader runner` to avoid the restricted default esbuild config-loader access to a parent directory.
- Backend mock tests cover valid endorsement, invalid reel ID, invalid voter hash, duplicate E11000 -> 409, and transaction callback failure without proceeding to counter update. These do not prove Mongo rollback behavior.
- Added opt-in `MONGODB_TEST_URI` integration coverage (replica set required) for connection, unique compound index, atomic count, and concurrent same-identity submissions. It was skipped in the current run because the test URI was not provided.
- Identity is a client-generated localStorage random token and is explicitly provisional, mutable, and not an authenticated person. It is not reliable proof of one human/one endorsement.
- Sanitized `npm run diagnose-db --workspace backend` reports category + code only; not run against Atlas here.
- Actual run: typecheck passed; 9 backend tests passed and 2 DB integration tests skipped; 1 frontend test passed; backend/frontend builds passed; audit still reported 2 critical MongoDB driver findings. No live DB, browser media, frame rate, or accessibility audit was run.

## Final review checklist (2026-12-17)

- [x] Existing Reel model has validated telemetry fields, timestamps, source/verification metadata.
- [x] AppealSignature schema has the unique `{ reelId: 1, voterHash: 1 }` index.
- [x] Seed is development-only, insert-only, repeatable, and does not delete records.
- [x] Integration tests require a separate `_test`/`-test` named database; tests clean only their own synthetic records.
- [x] Feed, observer lifecycle, pause/cleanup, telemetry HUD, marquee/reduced motion, player/stage filtering, AbortController, responsive CSS and semantic controls are implemented.
- [x] Demo preview is DEV-only, labeled synthetic, and disables endorsements.
- [x] Atomic endorsement transaction, duplicate 409 mapping, unit mocks, and opt-in database tests exist.
- [x] User manually reported Atlas connection success (`category=connected code=0`).
- [x] `.env` and `.npm-cache` are gitignored.
- [ ] Real test-database integration run is pending a separate `MONGODB_TEST_URI`.
- [ ] 60fps synthetic video generation/frame-rate verification unavailable: ffmpeg/ffprobe not installed; no sample video supplied.
- [ ] Browser playback/keyboard/responsive/WCAG audit pending manual browser verification.
- [ ] Teacher Slide 30 contract and verified esports source material remain unavailable.
- [ ] Two critical npm audit findings remain; preserve Mongoose 8/Express 5 and do not deploy publicly until fixed.

The browser `voterHash` is a mutable client token, not authenticated identity or proof of one human/one endorsement. The API contract remains provisional.

## Video and UI follow-up

The feed UI has a single feed scroller inside a fixed 100dvh app viewport, vertical snap, prominent synthetic/unverified badge, compact display titles, telemetry HUD with translucent backing over the video area, and larger endorsement buttons. Player and stage filters remain accessible above the feed. Motion reduction and IntersectionObserver behavior remain unchanged.

FFmpeg/FFprobe are unavailable. An attempt to use installed Chrome headless MediaRecorder to generate three watermarked WebMs failed before encoding because Chrome's GPU process could not initialize in this environment. No video file, frame-rate verification, or valid video URL was produced; existing fixture records were not updated with broken links. External media tool installation/download needs approval before retrying with a local encoder.

When videos are available, place only synthetic demonstration clips at `frontend/public/videos/`, name them clearly, then update the seed's `videoUrl` field with insert-only/update-only logic that does not modify `endorseCount`. Do not represent them as player footage or evidence.

## Video support status

- A PowerShell generator at `scripts/generate-synthetic-videos.ps1` uses locally installed FFmpeg to create three MP4 synthetic patterns (720x1280, 60fps, H.264, 10 seconds) with watermark/frame counter. It runs FFprobe and validates stream values.
- This environment cannot access the Winget installation directory outside the workspace. No video output exists, so verified media URLs are not live yet.
- Seed preflights the three files, then safely updates only existing documents matching the exact synthetic fixture title and source (`$set` only updates `videoUrl`), preserves IDs and `endorseCount`, inserts missing labeled fixtures, and deletes no documents. Seed execution waits for valid local assets.
- Current status remains: actual asset generation, FFprobe results, served URL check, and browser playback pending local PowerShell execution.

## FFmpeg drawtext fix

- Replaced the fragile second `drawtext` frame counter with a single quoted `SYNTHETIC DEMO` watermark; preserved moving shape/testsrc2 animation.
- `-vf` is passed as one argument in a PowerShell argument array. Output writes to a partial file and is moved to final only after FFprobe checks; failures remove partial files.
- User's exact FFmpeg error and diagnosis recorded in AI_FAILURE_AUDIT.md.
- Seed output filenames match generated filenames and updates only videoUrl on exact synthetic records; ID/counts preserved.
- Script syntax, tests, TS checks and builds verified. Actual encoding/FFprobe could not run here due sandbox denial accessing the Winget package directory. No actual video outputs are claimed.

## Watermark overlay generator

The generator uses a PNG watermark created with `System.Drawing` and a simple image overlay on `testsrc2`, avoiding FFmpeg drawtext parsing. FFprobe validates each output before publication. Failures clean temporary files and preserve previous valid outputs. The seed refuses missing or empty media before database connection.


# Homework 1 acceptance checklist (current review)

| Requirement | Status | Evidence / limitation |
|---|---|---|
| React/Vite/TypeScript UI and Express 5/Mongoose 8 backend | PASS | Existing workspaces; current checks pass |
| Health and read-only reel API | PASS | Implemented endpoints and mocked tests |
| Reel and AppealSignature schemas/index | PASS | Schema validation and index test |
| Atomic transaction endorsement, duplicate 409 | IMPLEMENTED BUT UNVERIFIED | Mock tests pass; isolated MongoDB integration tests skipped |
| Vertical snap feed, observer play/pause/cleanup | IMPLEMENTED BUT UNVERIFIED | Source present; no automated browser test available |
| Telemetry HUD, marquee, reduced motion | IMPLEMENTED BUT UNVERIFIED | Source/CSS present; visual contrast audit not run |
| Derived filters and AbortController | PASS | Pure filter test and source present |
| Synthetic seed safety | PASS | Preflight, exact fixture selectors, URL-only updates, no deletes/count resets; script was not executed |
| Three synthetic MP4s and FFprobe verification | BLOCKED | Files absent; sandbox cannot access Winget tools |
| Atlas connectivity | IMPLEMENTED BUT UNVERIFIED | User reported prior local successful diagnostic; current sandbox diagnostic stalled |
| Genuine case source context | PASS | Publisher notice and secondary reporting linked in API contract; no raw evidence is embedded |
| TypeScript, unit tests, production builds | PASS | See `HOMEWORK_1_TEST_REPORT.md` |
| Integration, browser, WCAG checks | BLOCKED | Isolated test URI and browser automation unavailable |
| Security audit | BLOCKED | Two critical MongoDB driver findings unresolved under Mongoose 8 |
| Teacher Slide 30 API contract | BLOCKED | Not supplied; current endpoint contract is provisional |

Additional provenance: PUBG/KRAFTON's September 23, 2026 notice states its investigation findings, sanctions, and appeal process. This is reported as the publisher's statement, not independently verified telemetry. No synthetic data is labeled genuine.

## Latest statuses

| Requirement | Status | Latest evidence |
|---|---|---|
| Required video paths exist and serve | PASS | Three nonempty files; Vite HEAD 200 video/mp4 |
| H.264/720x1280/60fps/10s/600 frames | IMPLEMENTED BUT UNVERIFIED | FFprobe is inaccessible in sandbox; run generator locally to inspect/validate |
| Seed fixtures updated in Atlas | BLOCKED | Compiled seed reached connection but stalled; no success result |
| Atlas connectivity | IMPLEMENTED BUT UNVERIFIED HERE | User previously reported local success; current sandbox ping stalled |

## Exact latest status

- PASS: All expected video files exist, are nonzero MP4 containers, and Vite serves each as `video/mp4` HTTP 200.
- IMPLEMENTED BUT UNVERIFIED: H.264/pixel format/resolution/frame rate/duration; FFprobe cannot execute in sandbox.
- BLOCKED: Current API reel-list request timed out; safe seed connection attempt did not complete. No seed success claimed.
- PASS: health endpoint returned `ok`.

## Verification correction and remaining status (2026-12-18)

The user's preceding full local run recorded 13 PASS, 6 FAIL, 1 SKIPPED, and 1 BLOCKED. That run confirmed all three generated clips with FFprobe (H.264, 720x1280, yuv420p, 60 fps, 600 frames, 10 seconds), Atlas connection and development seed, unit tests, type checks, production builds, `/api/health`, and a valid reels page. It did not complete the separate MongoDB integration suite.

After fixes, the Codex workspace rerun recorded 12 PASS, 2 FAIL, 3 SKIPPED, and 3 BLOCKED. It passed unit tests, TypeScript, both production builds, API health/reels, Vite preview, and all three video URL checks (HTTP 206, `video/mp4`, matching total sizes, and readable bytes). This sandbox could not locate FFmpeg/FFprobe and did not complete Atlas connection after safe URI-shape validation; it did not regenerate media, seed, or run integration tests. The user's local FFprobe and seed results above remain the current evidence for those tasks.

| Area | Current status | Evidence / limitation |
|---|---|---|
| Existing three synthetic MP4s | PASS (user-run FFprobe) | H.264, 720x1280, yuv420p, 60 fps, 600 frames, about 10s each; files were not regenerated during the sandbox rerun |
| Frontend preview and video URLs | PASS (latest sandbox rerun) | Vite preview started with `--configLoader runner`; 5173 page returned HTTP 200; all clips returned HTTP 206 `video/mp4`, correct total bytes, and readable range bytes |
| Atlas connectivity and development seed | PASS (user-run) | User reported `category=connected code=0` and successful seed; latest sandbox attempt timed out after `category=uri-structure code=valid authSource=admin` |
| Three real MongoDB integration tests | BLOCKED | Isolated URI construction is corrected and synthetic-tested, but the sandbox could not establish Atlas connectivity, so no test database preflight or database integration result is claimed |
| Unit tests, TypeScript, production builds | PASS | Latest automation run passed all three root commands; the earlier user report counted 13 unit tests |
| Browser video playback | SKIPPED | No Playwright/Puppeteer package or browser automation tool is available; the HTTP media bytes and MIME type were verified |
| Security audit | FAIL / unresolved | npm audit reports two critical package entries; `mongodb@6.20.0` is required by `mongoose@8.24.15` (`~6.20.0`). The critical SRV advisory is patched at mongodb 7.8.0, outside that range. No force upgrade was used. |

The verifier does not stop port owners: it reuses only matching healthy services and otherwise reports PID/process name as a port conflict. Current-run startup evidence was API PID 13072 reused; the frontend Vite preview started from `frontend/` with the local CLI and runner config loader. Neither of these changes modifies `backend/.env`.

Audit advisory IDs and affected ranges: [GHSA-qmhq-mh7j-xr7c](https://github.com/advisories/GHSA-qmhq-mh7j-xr7c) (critical, mongodb <7.8.0), [GHSA-77w5-j825-v4qm](https://github.com/advisories/GHSA-77w5-j825-v4qm) (high, mongodb 6.11.0–<6.22.0), and [GHSA-c5cf-gf4q-92vj](https://github.com/advisories/GHSA-c5cf-gf4q-92vj) (moderate, mongodb 6.7.0–<7.9.0). npm's two critical count entries are the mongodb package and mongoose's transitive aggregate, not two separate critical GHSA advisories. See `AI_FAILURE_AUDIT.md` for scope and remediation constraints.

## Latest review: visible feed and endorsements

- The live reels API returned three database-backed synthetic records with root-relative URLs `/videos/himass-synthetic-60fps.mp4`, `/videos/tanvuu-synthetic-60fps.mp4`, and `/videos/stage-synthetic-60fps.mp4`. Vite returned HTTP 206, `video/mp4`, and readable ranged bytes for each. Existing media files were not regenerated.
- Frontend now resolves those paths against the frontend origin, keeps a visible video element, preserves observer autoplay/pause/cleanup, exposes manual play/pause controls and reports media errors accessibly. Automated browser playback could not be performed in this execution; HTTP media delivery is verified, actual decode/playback remains unverified here.
- Root cause of the disabled button was one broad synthetic check that disabled every synthetic fixture, including seeded database-backed records. Offline fixtures remain disabled. Database-backed fixtures can accept test votes only when `NODE_ENV=development`, `ENABLE_SYNTHETIC_TEST_ENDORSEMENTS=true`, and `VITE_ENABLE_SYNTHETIC_TEST_ENDORSEMENTS=true` are all active. Server health reports whether its side is enabled.
- Test votes are stored separately from community endorsements in `synthetic_test_endorsements`, protected by a unique `{ reelId: 1, voterHash: 1 }` index, and displayed as `TEST ENDORSEMENTS · NOT COMMUNITY SUPPORT`. They do not increment `Reel.endorseCount` or create `AppealSignature` records. Production never enables the routes. The browser-provided hash remains a provisional deduplication token, not authenticated identity.
- Latest tests in this workspace: backend 16 passed and 3 isolated MongoDB tests skipped; frontend 4 passed. Both TypeScript checks and both production builds passed. Live isolated database transactions and browser playback were not verified in this execution.
- Existing npm audit findings remain unresolved (two critical package entries); deployment remains blocked. Teacher Slide 30 contract and verified raw esports source material are still outstanding.
## Final status — 2026-12-18

- [x] Seeded database fixtures resolve to the three existing local synthetic videos; HTTP range delivery and `video/mp4` content type passed.
- [x] Frontend includes explicit frontend-origin URL resolution, visible playback errors, accessible play/pause controls, telemetry overlay, scroll snapping, and observer lifecycle cleanup.
- [x] Local test endorsements are development-only, double opt-in, and isolated from community endorsement documents/counters.
- [x] Mock API tests exercise feature gating, separate persistence route shape, duplicate 409 handling, and no community counter writes.
- [ ] Real isolated MongoDB integration assertions: attempted with a distinct `lab5_integration_test` database URI; setup timed out in this environment. Four integration tests were skipped in the final offline run.
- [ ] Actual browser decode/autoplay and responsive screenshot audit: not verified; browser automation launch was blocked.
- [ ] npm audit still reports two critical package entries; do not publicly deploy.

Latest test totals: backend 16 passed + 4 isolated integration tests skipped; frontend 4 passed. TypeScript and production builds passed for both workspaces.
## Runtime verification — 2026-12-18

- [x] Root `npm.cmd run demo:hw1` launcher added; synthetic self-test passed flag propagation, capability agreement, safe process matching, and Windows PID parsing.
- [x] Windows port check uses `netstat`; only verified Lab 5 processes are stopped. Unknown listeners are left untouched.
- [x] Vite reported development=true and test flag=true. Fresh API health reported test flag=true.
- [x] Backend 19 tests passed, 4 isolated MongoDB integration tests skipped; frontend 7 passed. TypeScript and production builds passed.
- [ ] MongoDB was disconnected in this execution environment; UI keeps synthetic test voting disabled until connected. User-reported local Atlas success remains separate evidence.
- [ ] Browser playback was not verified; browser launch was blocked by the environment.