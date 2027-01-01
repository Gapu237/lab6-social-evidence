# Lab 6 — Social Evidence Feed and Upload Pipeline

This workspace is a Lab 6 copy of the completed Lab 5 project. It keeps the existing Express/Mongoose reel API, and replaces the Lab 5 browser view with a responsive Social Evidence Feed for `#JusticeForHimassTanVuu`.

## Local demo mode

With no Firebase, Pusher, or MongoDB credentials, the site runs in a clearly marked local demo mode. All included posts are synthetic UI fixtures, not real-world allegations or evidence. New submissions and uploaded image previews remain in the browser session and are not sent to a server. Like and share actions are local presentation behavior. Verification is moderator-only and is disabled for ordinary visitors. When external services are configured, Sprint 2 provides authenticated media upload and post APIs; likes and verification remain presentation-only controls.

Firebase and Pusher client integration activates only when configured. Browser Firebase values in `frontend/.env` are public client configuration; never put service account keys, MongoDB credentials, or other private secrets in Vite variables. The Pusher client subscribes to `post-created` deltas on the configured channel and disconnects on component cleanup. Sprint 2 adds the backend event publisher and server-side authorization for media posts.

## Requirements

- Node.js 20.19+ or 22.12+ and npm.
- Optional MongoDB Atlas configuration for the preserved Lab 5 reel API.
- Optional Firebase project with Email/Password Authentication enabled.
- Optional Pusher app key/cluster. Server-side publishing is not included.

## Setup (PowerShell)

From this directory:

```powershell
Copy-Item frontend\.env.example frontend\.env
Copy-Item backend\.env.example backend\.env
npm.cmd install --cache .\.npm-cache
```

Edit `frontend/.env` only if configuring Firebase/Pusher. Firebase `VITE_*` settings are visible to browsers and must contain public web-app configuration only. Edit `backend/.env` to set a MongoDB URI if reel API data is needed. Keep secrets in the backend `.env`, which is ignored by Git.

Start both API and frontend:

```powershell
npm.cmd run dev
```

Open <http://localhost:5173>. API health is at <http://localhost:4000/api/health>. To run only the frontend demo:

```powershell
npm.cmd run dev --workspace frontend
```

## Verification commands

```powershell
npm.cmd run typecheck
npm.cmd run lint
npm.cmd test
npm.cmd run build
```

The frontend tests cover delta deduplication and subscription cleanup; backend tests remain the Lab 5 API regression suite. No browser console or assistive-technology audit is claimed unless run separately in a browser.

## Sprint 1 scope and remaining integration work

The feed includes StoriesStrip, EvidenceUploadForm, PostStream, PostCard, accessible login and registration dialogs, and Like/Verify/Share controls. Dialog forms use native `FormData`, associated labels and accessible names. Firebase uses the modular SDK and auth observer cleanup. Strict TypeScript and Zod validation are enabled. Native browser `FormData` is used for submission; no Node `form-data` browser dependency or manually set multipart boundary is used.

To make submissions persistent, add authenticated server endpoints for social posts and safe file uploads, with size/type validation, authorization, provenance fields, and moderation workflow. Add moderator identity/role enforcement before enabling verification. To enable realtime updates, publish validated events from that backend and configure Pusher channel authorization. Never treat community likes as verification.

## Final Lab 6 Sprint 1 verification (2026-12-18)

The following checks were run in the Lab 6 workspace against the running local demo site at `http://localhost:5173`:

- Playwright browser suite: **3 passed**. Covered synthetic post creation, image selection/preview, Like pressed state, Share clipboard output, login and registration dialogs, form labels and validation attributes, initial and restored dialog focus, Escape close, keyboard access to composer actions, dynamic accessible names, `aria-pressed`, and the disabled moderator Verify control. The suite captured browser console errors, page errors, and React-related console warnings; none were reported.
- TypeScript: **passed** for backend and frontend.
- ESLint: **passed** for frontend source, Playwright tests, and config.
- Unit tests: **backend 19 passed, 4 MongoDB integration tests skipped; frontend 9 passed**. Integration tests were skipped because no isolated MongoDB test URI was supplied.
- Production build: **passed**. Vite reports a ~500 KB JavaScript chunk and harmless dependency annotation warnings.
- Secret-ignore checks: `backend/.env`, `frontend/.env`, `.npm-cache`, and `node_modules` match ignore rules. `.env.example` files are explicitly allowed and contain blank credential placeholders. No local `.env` files are tracked.

### Audit findings and deployment blocker

`npm audit` and `npm audit --omit=dev` both report two critical findings: `mongodb` (transitive runtime dependency) and `mongoose` (direct backend runtime dependency). The locked tree is Mongoose 8.24.15 with MongoDB driver 6.20.0. The driver advisory affects the production backend; it is reachable when using a vulnerable MongoDB driver with an `mongodb+srv://` URI and crafted SRV DNS records. The wrapper entry for Mongoose reflects its affected driver dependency. The same driver line also has high and moderate advisories.

The audit's complete fix is Mongoose 9.14.2, a major upgrade. Mongoose 8 pins the MongoDB driver to its 6.x compatibility range; overriding it to 7.x would be outside that tested compatibility range. No safe compatible fix was available, so no forced upgrade or override was applied. Until the backend is migrated and tested on Mongoose 9 / MongoDB driver 7.9+, treat MongoDB-backed production use as blocked. An explicit-host `mongodb://` connection string avoids the specific SRV-redirect attack path but does not resolve the other reported driver advisories.

### Integrations not verified

- Firebase was not configured, so browser auth was verified only in labeled local demo mode; no Firebase sign-in or registration request was made.
- No MongoDB credentials or isolated test URI were supplied, so database connection, persistent reels, seed behavior, and integration tests were not verified in this final run.
- No Pusher key, cluster, channel authorization, or server-side event publisher was configured. Client cleanup and delta deduplication were checked by code and unit tests, but no external Pusher event was received.

To run the Playwright suite, first keep the local site running at port 5173. Install Playwright's Chromium binary once if needed, then run:

```powershell
npm.cmd exec --workspace frontend -- playwright install chromium
npm.cmd run test:e2e --workspace frontend
```

# Lab 6 Sprint 2 — Signed direct media upload

## Implemented pipeline

- `POST /api/v2/media/sign` requires a Firebase Admin verified Bearer ID token and accepts only a strict `{ contentType, size }` body. MIME must be JPEG, PNG, or WebP; requested size is 1 byte through 5 MiB. It issues a 3600-second S3-compatible presigned PUT URL; `X-Amz-Expires=3600` is generated by the storage provider, with signed Content-Type and server-generated owner/expected-size metadata. This R2 contract returns `uploadUrl`, `objectKey`, `expiresIn`, and required headers; it differs from the Cloudinary signature response and does not expose a Cloudinary API secret.
- The browser `ImageUpload` component previews and removes selected images, reports XMLHttpRequest upload progress, supports cancellation, requests a signed URL, uploads the binary directly to Cloudflare R2, then sends only `objectKey` and `caption` to `POST /api/v2/posts`.
- `POST /api/v2/posts` verifies the authenticated UID namespace and signed object metadata, reads the stored object's actual size/type and magic bytes, rejects and attempts to delete invalid uploads, moves valid images from `uploads/` to `media/`, constructs the canonical media URL from server configuration, and persists the post. Client `authorUid` or `mediaUrl` fields are rejected.
- `GET /api/v2/posts` returns the public feed. A configured server Pusher client publishes `post-created` deltas; the React client validates, incrementally inserts, and deduplicates them by `_id` and cleans up listeners/connections.
- The existing Sprint 1 synthetic local demo remains available when Firebase is not configured. It never calls protected upload endpoints. The test-only mock bearer token is accepted only when `NODE_ENV=test` and `AUTH_TEST_MODE=true`.

No GridFS or Multer packages were present in the Lab 5 copy, so no legacy upload dependency was retained or removed. Uploads use direct PUT; the API does not accept multipart file bodies.

## External service setup

1. Create an R2 bucket and an R2 API token scoped to that bucket with object read/write permissions. Set `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, and `R2_BUCKET_NAME` in `backend/.env`. Configure an HTTPS custom media domain and set it as `R2_PUBLIC_BASE_URL`. Configure the bucket CORS policy to permit browser `PUT` from the frontend origin and the `Content-Type`, `x-amz-meta-authoruid`, and `x-amz-meta-expectedsize` headers. Images promoted under `media/` are intended to be publicly readable. Add an R2 lifecycle rule to clean abandoned objects under `uploads/`; successfully accepted uploads are moved out of that prefix.
2. In Firebase Console, enable Email/Password Authentication and create a dedicated server service account with the minimum Firebase Auth verification permissions. Set `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, and `FIREBASE_PRIVATE_KEY` in `backend/.env`, or configure Application Default Credentials on the backend host. Keep the service-account private key exclusively on the backend. The `VITE_FIREBASE_*` web-app settings are public browser configuration, not service-account credentials.
3. Create a Pusher Channels app. Put its App ID, public key, secret, and cluster into backend `PUSHER_APP_ID`, `PUSHER_KEY`, `PUSHER_SECRET`, and `PUSHER_CLUSTER`. Copy the public key and cluster into frontend `VITE_PUSHER_KEY` and `VITE_PUSHER_CLUSTER`; use the same `PUSHER_CHANNEL` and `VITE_PUSHER_CHANNEL` value. The feed uses a public channel because feed posts and images are public. No credentials are included in this workspace.
4. Configure `MONGODB_URI` for the application database. For integration tests, use a separate isolated test database and `MONGODB_TEST_URI`; do not use a production database for tests.

Copy examples only if local files do not already exist, so existing credentials are not overwritten:

```powershell
if (!(Test-Path backend\.env)) { Copy-Item backend\.env.example backend\.env }
if (!(Test-Path frontend\.env)) { Copy-Item frontend\.env.example frontend\.env }
```

Restart Vite after changing `frontend/.env`. Never copy backend credentials into frontend variables or client code.

## Verification commands

Run from the project root after configuring the needed services:

```powershell
npm.cmd install --cache .\.npm-cache
npm.cmd run typecheck
npm.cmd run lint
npm.cmd test
npm.cmd run build
npm.cmd run dev
```

With the site available at `http://localhost:5173`, install Playwright's browser once and run the browser suite:

```powershell
npm.cmd exec --workspace frontend -- playwright install chromium
npm.cmd run test:e2e --workspace frontend
```

The backend upload tests use an in-memory storage adapter and mock Mongoose model operations. They cover missing/invalid auth, test-only mock-auth isolation, size/MIME validation, signed expiry and headers, bad binary signatures, ownership and forged metadata rejection, successful sign-then-post flow, canonical URL construction, and feed listing. Frontend unit tests cover PUT progress, HTTP failure and cancellation. Playwright covers local-demo post creation/image selection/removal, login/registration, clipboard Share, Like state, keyboard behavior, labels, dialog focus, and moderator controls. MongoDB-backed integration behavior still requires an isolated test database.

## Security audit and production readiness

The installed backend remains on the instructor-required Mongoose 8 line: Mongoose 8.24.15 with MongoDB Node driver 6.20.0. The current npm audit reports two critical entries (`mongodb` and its direct consumer `mongoose`) in the production dependency tree. The critical SRV validation fix requires MongoDB driver 7.8.0, and npm's complete fix selects Mongoose 9.14.2, a major upgrade. Mongoose 8 pins driver `~6.20.0`; forcing an out-of-range driver was not considered safe. No `npm audit fix --force`, override, or silent major upgrade was applied. A migration to Mongoose 9 / driver 7.9+ requires a separate compatibility pass and live isolated MongoDB tests before deployment.

The driver also has a high-severity timeout advisory and a moderate OIDC environment advisory. The timeout advisory applies when `timeoutMS` is configured; this code does not set it. The OIDC advisory requires configured OIDC callback and `ENVIRONMENT` settings; this app does not configure those options. Those narrower conditions do not clear the critical finding for a deployment using `mongodb+srv://`.

No Firebase, R2, Pusher, or MongoDB credentials were available for this implementation run. Therefore real token verification, signed R2 traffic, persisted MongoDB reads/writes, Pusher publishing/delivery, and isolated MongoDB integration tests are **unverified**. Do not treat the app as production-ready while the production dependency audit still reports critical issues.

## Sprint 2 implementation run results (2026-12-18)

- TypeScript: **passed** for both workspaces.
- ESLint: **passed**.
- Vitest: **backend 27 passed, 4 isolated MongoDB tests skipped; frontend 12 passed**.
- Playwright: **3 passed** against the production preview at `http://localhost:5173`. Browser tests stub only `/api/health` as offline to exercise local demo UI without a backend; they report no browser errors or React warnings. They cover file type/size messages and preview removal, but do not send an actual signed R2 upload.
- Production build: **passed**. The build also scanned the emitted client assets for backend-only secret configuration names and passed. Vite retains a >500 KB bundle warning and harmless Zod annotation warnings.
- `npm audit` and `npm audit --omit=dev`: **not clean; two critical findings remain** in production dependencies. No compatible Mongoose 8 fix was available without forcing an unsupported driver range; no breaking upgrade was applied.
- Real Firebase token verification, R2 signing/upload/HEAD/copy, MongoDB persistence, and Pusher publication/delivery were not exercised because service credentials are unavailable. The signed-URL TTL test uses the isolated fake storage adapter, not a live Cloudflare signer.


## Lab 6 Sprint 3 — MCP audits and bounded browser QA

The dedicated `mcp-server/` workspace uses the published `@modelcontextprotocol/server` 2.6.0 SDK and `zod/v4`. Its stdio server exposes `scan_env_secrets`, `audit_wcag_route`, and `propose_a11y_patch` with strict schemas, plus a bounded read-only project-file inspector. Secret scans combine regex checks with TypeScript AST checks, inspect local dotenv files without returning values, and never write files. Route audits launch headless Chromium and collect a real Playwright ARIA snapshot; `locator.ariaSnapshot()` is the supported replacement for the removed `page.accessibility.snapshot()` API. Patch proposals use an MCP user elicitation round trip; the approval is bound to the target and SHA-256 patch hash, expires after five minutes, and is enforced before source writes. Only regular source files under the three workspace `src/` roots are writable. Expected tool failures are returned as `isError: true`; stdio diagnostics are sent to stderr.

The QA runner retains its Gemini integration and now also has an OpenAI Agents SDK path. The installed SDK is `@openai/agents` 0.25.0: it does not export the requested `ToolLoopAgent` or `isStepCount`; the supported `Agent` + `run({ maxTurns: 15 })` API is used and the tool executor has a separate 15-call guard. Mutating tools request user approval through SDK approval handling and MCP elicitation; Gemini receives read-only tools. Set `GEMINI_API_KEY` or `OPENAI_API_KEY` only in the local MCP process environment. No model API execution is claimed without a key. The server currently exposes stdio only; no Streamable HTTP server is enabled.

### Sprint 3 commands (PowerShell)

```powershell
npm.cmd ci
npm.cmd run mcp:build
npm.cmd run mcp:stdio
```

In another terminal, after starting the site and browser, configure the two MCP stdio endpoints. For Chrome DevTools, start a separate headless Chrome profile with remote debugging enabled (with `chrome.exe` available on `PATH`):

```powershell
Start-Process -FilePath 'chrome.exe' -WindowStyle Hidden -ArgumentList @('--headless=new','--remote-debugging-port=9222','--user-data-dir=.local-verification/chrome-devtools','http://localhost:5173')
```

Then set the command/argument pairs for the installed Playwright MCP and Chrome DevTools MCP servers in `PLAYWRIGHT_MCP_COMMAND`, `PLAYWRIGHT_MCP_ARGS` (JSON array), `CHROME_DEVTOOLS_MCP_COMMAND`, and `CHROME_DEVTOOLS_MCP_ARGS`; optional `*_CWD` values select their working directory. `.mcp.json.example` documents a config-file alternative. Then run:

```powershell
New-Item -ItemType Directory -Force .local-verification | Out-Null
$env:PLAYWRIGHT_MCP_COMMAND = 'npx.cmd'
$env:PLAYWRIGHT_MCP_ARGS = '["--yes","@playwright/mcp@0.0.88","--headless","--user-data-dir",".local-verification/playwright-mcp-profile"]'
$env:CHROME_DEVTOOLS_MCP_COMMAND = 'npx.cmd'
$env:CHROME_DEVTOOLS_MCP_ARGS = '["--yes","chrome-devtools-mcp@1.17.0","--browserUrl","http://127.0.0.1:9222"]'
npm.cmd run mcp:qa
```

`npm.cmd run check:secrets` builds the MCP workspace and runs the local redacted secret scanner. It exits nonzero when an error finding is present. `npm.cmd run mcp:test` runs the fake-defect fixtures, QA-loop approval/budget tests and real JSON-RPC stdio subprocess tests.

### Latest focused corrections and verification

The R2 presigner now signs Content-Type and ownership metadata, stores the hashed UID namespace consistently, and uses an ETag conditional read/copy to reject object replacement between validation and promotion. The AWS SDK presigner test uses synthetic credentials only and checks signed headers/expiry without making a network request. Focused backend media tests passed (28 passed, 4 skipped), backend and MCP TypeScript checks passed, and MCP tests passed (12 passed). The remote GitHub Actions run for the current main commit still fails in `npm run test`; typecheck, lint and `npm ci` passed in that run. Linux Rollup and esbuild optional packages are present in this local lockfile, but no corrective commit has been pushed.

### Sprint 3 CI and submission docs

`.github/workflows/ci.yml` runs reproducible `npm ci`, TypeScript, ESLint, Vitest, Playwright, builds, MCP protocol/audit tests, secret scanning and the production dependency audit. It deliberately does not suppress a failing audit. `AGENTS.md` documents architecture, security boundaries, standards and pull request rules. `docs/REQUIREMENTS_CHECKLIST.md`, `docs/TEST_RESULTS.md`, `docs/SUBMISSION.md` and `docs/exercise-3.2-career-skills.md` describe requirements and evidence.

The `/man-dan` route is a clearly labeled simulated football dashboard. It shows the current consecutive loss count, a second-from-bottom table position and safety gap, post-match reaction Stories, and a simulated periodic refresh. No live league API is connected. Sentry initializes from optional `VITE_SENTRY_DSN`, traces only localhost and `api.s3t-lab6.uit.edu.vn`, and reports actual Web Vitals callbacks through supported Sentry events because Sentry React 11.30.0 does not expose `setMeasurement`.

### Final integration and repository limitations

The Playwright MCP and Chrome DevTools MCP packages were resolved through `npx`, but successful live browser-tool calls were not verified: Playwright MCP could not create its default profile outside the workspace, and this process policy denied launching the Chrome remote-debugging browser. Workspace-local configuration is documented. Firebase, Cloudflare R2, MongoDB and Pusher remain unverified without credentials. GitHub lists `main`, `sprint-1`, `sprint-2` and `sprint-3`; the local `.git` metadata cannot be written, and Git did not have credentials for `git ls-remote`. The GitHub connector confirmed there are no workflow runs for the current `main` commit. No corrective commits or pushes were made. Review the tracked historical Chrome profile data before publishing a new commit.

The exact Node test, build, browser and security scan results from the final run are recorded in [docs/TEST_RESULTS.md](docs/TEST_RESULTS.md). The audit still reports critical Mongoose/MongoDB driver findings, so production readiness is blocked.

## PowerShell quick start and submission

From the Lab 6 project directory:

```powershell
npm.cmd ci
if (!(Test-Path backend\.env)) { Copy-Item backend\.env.example backend\.env }
if (!(Test-Path frontend\.env)) { Copy-Item frontend\.env.example frontend\.env }
npm.cmd run dev
```

Open `http://localhost:5173`. With blank safe examples, the app stays in synthetic local demo mode. To run one part only, use `npm.cmd run dev --workspace frontend` or `npm.cmd run dev --workspace backend`. Build the MCP server with `npm.cmd run mcp:build`, then use `npm.cmd run mcp:stdio` in a dedicated terminal. Configure Playwright and Chrome DevTools MCP subprocess environment variables from `.mcp.json.example`, set `$env:QA_URL = 'http://localhost:5173'`, then run `npm.cmd run mcp:qa`. The QA loop needs the configured third-party MCP commands and an accessible local browser; its real external-server integration remains unverified here.

Run the read-only workspace secret scan with `npm.cmd run check:secrets`. For browser tests, first build and start the local production preview in one PowerShell terminal:

```powershell
npm.cmd run build
npm.cmd run preview --workspace frontend -- --host 0.0.0.0 --port 5173
```

Then in another terminal install Chromium if needed and run `npm.cmd run test:e2e --workspace frontend`. CI starts its own preview. To create the clean source archive in the workspace, run `powershell -ExecutionPolicy Bypass -File .\scripts\create-submission-zip.ps1`; if Windows permissions allow Desktop writes, move the resulting ZIP with `Copy-Item .\Lab6_24521368_AuGiaPhuc.zip (Join-Path $HOME 'Desktop\Lab6_24521368_AuGiaPhuc.zip')`.

## Submission identification

Student: Âu Gia Phúc<br>
Student ID: 24521368

The final project contains Exercises 0.1–3.2 and Sprints 1–3 while preserving the genuine Sprint 1 commit in history. See [the requirements checklist](docs/REQUIREMENTS_CHECKLIST.md), [test results](docs/TEST_RESULTS.md), [submission status](docs/SUBMISSION.md), and [career skills reflection](docs/exercise-3.2-career-skills.md).

## Latest verification � 2027-01-01

Clean install and final local results: `npm ci` passed (582 packages); typecheck and lint passed; Vitest passed 68 tests with 0 failures and 4 skipped MongoDB integration tests; E2E passed 4/4; full production build passed; secret scan checked 102 files with 0 findings. Lighthouse measured 100/100 accessibility. HTML/JSON reports remain local as generated verification artifacts and are excluded from source commits.

The Playwright package expected Chromium 1260, while this Windows cache contains 1254. New browser installation stalled without progress; using the cached executable through `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` made all frontend E2E and MCP Chromium route tests pass. The app page produced no console warnings/errors.

Security audit after replacing `@openai/agents` with Node-20-compatible Vercel AI SDK 6 and OpenAI provider 3: 2 critical findings remain, 0 high/moderate/low. Both are Mongoose 8.24.15 / MongoDB driver 6.20.0 runtime dependency findings. The available fix is Mongoose 9.14.2, a major upgrade that requires human approval and integration verification. No override or force upgrade was used.

MongoDB tests skip because `MONGODB_TEST_URI` is absent and no local MongoDB listens on 27017. External Firebase, R2, Pusher, Sentry, OpenAI and Gemini credentials are unset. Existing remote sprint-3 Actions runs 50836024170 and 50836013481 passed all steps through secret scan but failed on `npm audit`; sprint-1 and sprint-2 have no runs. Current local changes remain unpushed because `.git` is read-only and Git CLI credentials are unavailable.

## Branch state and Mongoose 8 (2027-01-01)

Mongoose remains at 8.24.15, the latest Mongoose 8 release; it pins MongoDB driver `~6.20.0`. The critical SRV validation advisory is fixed only in MongoDB driver 7.8.0+, outside the Mongoose 8 dependency range. No supported Mongoose 8-compatible fix is available. The instructor Mongoose 8 requirement and this critical advisory conflict; no override or major upgrade was applied. The CI audit gate remains enabled and correctly fails on these findings.

Remote branch source audit: sprint-1 lacks the current typed EvidencePostCard and backend media route; sprint-2 lacks the MCP server; sprint-3 lacks the Man Dan dashboard. None of the remote branches has been independently validated with the full local changes. Their existing history should be preserved with non-fast-forward merges, then pushed normally. No current-change Actions runs exist.

The local working tree retains all implementation and documentation changes. `.npm-cache`, `node_modules`, and `.env` are ignored. The user-owned workspace file is excluded from the staged change list. Final verified counts remain: 68 unit tests passed, 0 failed, 4 MongoDB tests skipped; 4/4 E2E; MCP 23/23; Lighthouse 100/100; secret scan 102 files/0 findings.
