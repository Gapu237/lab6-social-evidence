# Homework 1 local verification

Generated: 2026-12-18 01:04:14 +07:00

This report contains sanitized results only. It never includes database URIs, passwords, voter identities, or raw server errors.

| Check | Status | Result |
|---|---|---|
| Node and npm discovery | PASS | Node and npm CLI located. |
| FFmpeg/FFprobe discovery | PASS | Both executables launched successfully. |
| Video himass-synthetic-60fps.mp4 | PASS | H.264, 720x1280, yuv420p, 60/1 fps, 600 frames, 10.00s, 2602904 bytes. |
| Video tanvuu-synthetic-60fps.mp4 | PASS | H.264, 720x1280, yuv420p, 60/1 fps, 600 frames, 10.00s, 2595508 bytes. |
| Video stage-synthetic-60fps.mp4 | PASS | H.264, 720x1280, yuv420p, 60/1 fps, 600 frames, 10.00s, 2604215 bytes. |
| Synthetic video verification | PASS | All three required videos passed. |
| MongoDB connectivity | PASS | Sanitized diagnostic returned category=connected code=0. |
| Synthetic development seed | PASS | Seed command completed; exact synthetic keys only, existing IDs/counts preserved. |
| MongoDB test database isolation/permissions | PASS | A distinct test database accepted an isolated transaction and rollback. |
| MongoDB integration tests | PASS | Isolated MongoDB integration test file passed. |
| Frontend and backend unit tests | PASS | Root test command passed. |
| TypeScript checks | PASS | Root typecheck command passed. |
| Frontend and backend production builds | PASS | Root production build command passed. |
| npm audit | FAIL | 2 finding(s): 2 critical, 0 high, 0 moderate, 0 low. Packages: mongodb:critical, mongoose:critical. Installed tree: mongodb 6.20.0, mongoose 8.24.15 (mongodb range ~6.20.0), express 5.3.0. Advisory IDs/ranges: GHSA-qmhq-mh7j-xr7c:critical range=>=3.3.3 <7.8.0; GHSA-77w5-j825-v4qm:high range=>=6.11.0 <6.22.0; GHSA-c5cf-gf4q-92vj:moderate range=>=6.7.0 <7.9.0. |
| Backend port 4000 | PASS | Matching API already healthy on port 4000 (PID 13072 (node)); reused without stopping it. |
| Frontend port 5173 | PASS | Matching frontend already healthy on port 5173 (PID 27804 (node)); reused without stopping it. |
| GET /api/health | PASS | API returned the expected service signature and status=ok. |
| GET /api/v2/reels | PASS | Reels endpoint returned a valid page with 1 item(s). |
| Frontend preview | PASS | The expected application HTML/title returned HTTP 200 from port 5173. |
| Video URL himass-synthetic-60fps.mp4 | PASS | HTTP PartialContent, Content-Type=video/mp4, range/length=bytes 0-1/2602904; expected-file-bytes=2602904; read=2. |
| Video URL tanvuu-synthetic-60fps.mp4 | PASS | HTTP PartialContent, Content-Type=video/mp4, range/length=bytes 0-1/2595508; expected-file-bytes=2595508; read=2. |
| Video URL stage-synthetic-60fps.mp4 | PASS | HTTP PartialContent, Content-Type=video/mp4, range/length=bytes 0-1/2604215; expected-file-bytes=2604215; read=2. |
| Open browser | PASS | Default browser was asked to open the verified local frontend. |
| Browser video playback | SKIPPED | No Playwright/Puppeteer browser automation runtime is installed; HTTP media bytes and Content-Type were verified. |

## Runtime and verification notes

- Seed and database integration operations are gated on the sanitized connection check; integration tests additionally require a separate URI and replica-set transaction/isolation preflight.
- Seed writes are limited to the exact synthetic fixture keys; existing IDs and endorsement counts are preserved by the seed upsert.
- Synthetic video files are demonstration media and are not esports evidence.
- Services already healthy on ports 4000/5173 are reused. Unexpected listeners are reported by PID/process name and never terminated.
- Newly started backend/preview processes use explicit workspace working directories and bounded HTTP readiness checks; startup logs are reduced to safe marker categories.
- Browser autoplay/media decoding is reported separately and is skipped unless a browser automation runtime is installed.


## Final visible-feed rerun — 2026-12-18

| Check | Status | Result |
|---|---|---|
| Backend/frontend unit tests | PASS | Backend 16 passed; frontend 4 passed. |
| MongoDB integration tests | BLOCKED | Four isolated tests exist. A distinct test URI was derived in memory and one attempt timed out during MongoDB setup/cleanup before assertions. Final offline run skipped all four. |
| TypeScript | PASS | Backend and frontend passed. |
| Production builds | PASS | Backend and frontend passed; Vite emitted the production bundle. |
| API health | PASS | `/api/health` returned `status=ok`; local test-vote feature was disabled. |
| Reels API | PASS | Three synthetic records returned the expected root-relative video paths. |
| Video HTTP delivery | PASS | All 3 URLs returned 206, `video/mp4`, and readable range bytes. Existing clips were preserved. |
| Browser video playback | BLOCKED | Isolated Chrome automation launch was blocked by the environment command policy; actual decode/autoplay is not claimed. |
| npm audit | FAIL | Two critical package entries remain unresolved under Mongoose 8. |

No database seed or endorsement write was run in this continuation. The URI derivation helper emitted the isolated URI only into an in-memory PowerShell variable; no connection string or credential was printed. The application `.env` and video files were not modified.
## Runtime demo command — 2026-12-18

| Check | Status | Result |
|---|---|---|
| Demo runner self-test | PASS | Flags, capability agreement, safe process matching, and PID parsing passed. |
| Port/stale API | PASS | Stale Lab 5 API stopped by health fingerprint; compatible Vite server reused. |
| Frontend/backend test flags | PASS | Vite and fresh API health both reported the development test flag enabled. |
| MongoDB readiness | BLOCKED | Fresh backend reported disconnected in this environment; no credentials were printed. |
| Reels/test-vote readiness | BLOCKED | Database was disconnected; persistence was not tested. |
| Browser playback | BLOCKED | Browser launch was blocked; playback is unverified. |
| Tests/typechecks/builds | PASS | Backend 19 passed / 4 DB tests skipped; frontend 7 passed; both typechecks and builds passed. |

The user's successful local Atlas and FFprobe results remain separate evidence. No records, counts, credentials, or MP4 files were modified.