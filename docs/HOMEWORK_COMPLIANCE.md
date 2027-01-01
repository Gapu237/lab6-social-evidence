# Homework 1–6 Compliance

Verification reflects this local workspace on 2027-01-01. `PASS` means source and the named local check agree. `BLOCKED` means the required external service, browser, reference slide file, or remote action was unavailable. No browser, Lighthouse, live-service, deployment, or GitHub Actions result is inferred from source alone.

The Homework 4–6 contract text provided in the conversation was used directly. The referenced instructor source files and original slide files were not found in the workspace, so byte-for-byte/reference-code comparison is unavailable.

## Homework 1 — Social Evidence Platform

| Requirement | Implementation | Verification method | Actual result | Status |
| --- | --- | --- | --- | --- |
| React 19 `createRoot`, strict TypeScript and Zod input validation | `frontend/src/main.tsx`, `frontend/src/auth.ts`, `frontend/tsconfig.json` | `npm run typecheck`; source inspection | Typecheck passed; app mounts with `createRoot`; auth and post event data use Zod | PASS |
| Newsfeed, incident Stories, stable `_id` keys | `frontend/src/main.tsx` | frontend Vitest; source inspection | `PostStream` maps stable IDs; Stories strip and feed are present | PASS |
| Accessible cards, semantic controls, `aria-pressed`, lazy caption-alt image and semantic time | `frontend/src/EvidencePostCard.tsx` | typecheck; ESLint; Playwright E2E attempt | Source implements contract; browser could not launch locally | PASS (source); BLOCKED (browser) |
| Verification UI does not claim factual evidence verification | `frontend/src/EvidencePostCard.tsx` | source inspection | UI states it is a local interface demonstration and not independent factual verification | PASS |
| Native `FormData`, upload progress, optimistic insert and rollback | `frontend/src/main.tsx`, `frontend/src/upload.ts` | frontend Vitest; typecheck | Upload uses native form data/XHR progress; remote post rolls back on upload failure | PASS |
| Pusher delta deduplication and cleanup | `frontend/src/main.tsx`, `frontend/src/socialFeed.ts` | frontend Vitest | Feed suite passed; duplicate delta and cleanup tests are present | PASS |
| Express 5, Mongoose 8 strict post schema, timestamps and descending index | `backend/src/app.ts`, `backend/src/models/post.ts` | backend Vitest, typecheck | Backend suite: 28 passed, 4 isolated Mongo tests skipped | PASS (code/tests); BLOCKED (live DB) |
| Signed media, Firebase Bearer auth and 401 for unauthorized access | `backend/src/routes/media.ts`, `backend/src/middleware/require-auth.ts`, `backend/src/storage/media-storage.ts` | backend media tests | Missing and invalid token requests return 401; fake storage tests pass | PASS (local tests); BLOCKED (live Firebase/R2) |
| No GridFS or obsolete Heroku endpoints; synthetic demo labeling | `package-lock.json`, frontend source, repository search | `rg` search; secret scan | No GridFS or `herokuapp.com` references found; demo is labeled synthetic | PASS |
| Zero frontend console warnings/errors | `frontend/e2e/social-feed.spec.ts` | Playwright E2E with cached Chromium | All four browser tests passed; any page console warning/error or page error fails the suite; none occurred | PASS |

## Homework 2 — MCP Server and QA Agent

| Requirement | Implementation | Verification method | Actual result | Status |
| --- | --- | --- | --- | --- |
| Exact tools `scan_env_secrets`, `audit_wcag_route`, `propose_a11y_patch` | `mcp-server/src/server.ts` | MCP stdio protocol test | Tool listing returns all three names, schemas and annotations | PASS |
| Read-only regex + AST secret scan; redact values; inspect local dotenv | `mcp-server/src/audits.ts` | MCP Vitest and `npm run check:secrets` | Secret fixture tests passed; final workspace scan: 102 files, 0 findings, values redacted | PASS |
| Real Playwright Chromium route audit and ARIA snapshot | `mcp-server/src/server.ts`, `mcp-server/src/__tests__/protocol.test.ts` | MCP test with cached Chromium 1254 via `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` | Real fixture route audited; ARIA snapshot and violation findings returned; browser cleanup passed | PASS |
| WCAG button names, form labels and heading sequence | `mcp-server/src/server.ts` | Browser route test when Chromium is installed | Implemented; no local snapshot result | BLOCKED |
| Unified diff, exact-target approval, expiry and confined write | `mcp-server/src/server.ts`, `mcp-server/src/__tests__/patch-approval.test.ts` | MCP SDK inspection + patch approval tests | MCP elicitation, SHA-256 binding, five-minute HMAC state, stale-source check and source-root allowlist; patch tests passed | PASS |
| Human denial/missing approval leaves source unchanged | `mcp-server/src/server.ts`, `mcp-server/src/__tests__/patch-approval.test.ts` | Unit tests | Missing/denied approval and stale source tests left fixture unchanged | PASS |
| `ToolLoopAgent` with 15-step stop; preserve Gemini | `mcp-server/src/qa-agent.ts`, `mcp-server/package.json` | MCP Vitest with `MockLanguageModelV3` and SDK declaration inspection | Vercel AI SDK 6.0.356 `ToolLoopAgent` stopped at exactly 15 tool calls; Gemini remains read-only and capped. SDK 6 exports `stepCountIs`, so local `isStepCount` aliases that exact equivalent; SDK 7 exports `isStepCount` but requires Node 22, conflicting with Node 20 CI | PASS (bounded contract); documented name compatibility |
| Stdio diagnostics on stderr | `mcp-server/src/server.ts`, `mcp-server/src/qa-agent.ts` | MCP JSON-RPC test and source inspection | Protocol responses use stdout; transport/process diagnostics use stderr | PASS |
| Streamable HTTP Origin validation | `mcp-server/src/qa-agent.ts` | Source inspection | The project runs a stdio MCP server only; no Streamable HTTP server is enabled | N/A (HTTP server disabled) |

## Homework 3 — Man Dan FC, CI/CD and Observability

| Requirement | Implementation | Verification method | Actual result | Status |
| --- | --- | --- | --- | --- |
| Consecutive losing streak and edge cases | `frontend/src/manDan.ts`, `frontend/src/manDan.test.ts` | frontend Vitest | Empty, one loss, streak, win reset and draw reset tests passed | PASS |
| Second-from-bottom standings position and gap | `frontend/src/manDan.ts`, `frontend/src/ManDanDashboard.tsx` | frontend Vitest and Playwright E2E | Helper edge tests and dashboard browser assertions passed; displayed position and gap are synthetic | PASS (unit/E2E) |
| Post-match reaction Stories and live updates | `frontend/src/ManDanDashboard.tsx` | source inspection; E2E attempt | Reaction Stories and periodic simulated refresh exist; no live football source is connected | PASS (simulated UI); BLOCKED (live integration) |
| Keyboard navigation, focus, names, contrast and WCAG 2.2 AA | `frontend/src/main.tsx`, `frontend/src/style.css`, `frontend/e2e/social-feed.spec.ts` | Playwright and Lighthouse | Keyboard/focus and accessible names passed; final Lighthouse accessibility 100/100 with no failed audits. Full manual WCAG 2.2 AA conformance was not certified | PASS (automated checks); BLOCKED (full conformance claim) |
| Clearly distinguish simulated data | `frontend/src/ManDanDashboard.tsx` | source inspection | Persistent `SIMULATED FOOTBALL DATA` label and synthetic fan labels | PASS |
| GitHub Actions TypeScript, ESLint, Vitest, build and Playwright on push/PR | `.github/workflows/ci.yml` | workflow source inspection; GitHub run lookup | Local workflow checks pass; prior remote sprint-3 runs completed all checks through secret scan, then failed at `npm audit` | PASS (configuration); FAIL (remote audit gate) |
| Sentry tracing and restricted propagation | `frontend/src/observability.ts`, `frontend/src/main.tsx`, `frontend/.env.example` | typecheck, frontend unit tests, production build | SDK 11.30.0 integration builds; DSN is optional; targets limited to localhost and instructor API | PASS (local code); BLOCKED (live Sentry) |
| Actual LCP, INP and CLS collection | `frontend/src/observability.ts` | frontend Vitest | `web-vitals` callbacks wired; unit fixtures check units/targets. No real browser measurement captured | PASS (wiring); BLOCKED (actual measurement) |
| Lighthouse accessibility score ≥95 | Frontend app | Lighthouse CLI against `http://127.0.0.1:5173` using cached Chromium 1254 | Final accessibility score **100/100**; no failed accessibility audits; JSON and HTML reports saved in `docs/lighthouse-report.report.json` and `.html` | PASS |

## Homework 4 — Signed Media Contract

| Requirement | Implementation | Verification method | Actual result | Status |
| --- | --- | --- | --- | --- |
| Authenticated `POST /api/v2/media/sign`, 401 for bad token | `backend/src/routes/media.ts`, `backend/src/middleware/require-auth.ts` | backend media tests | Unauthorized and invalid token tests pass | PASS |
| R2 provider-enforced 3600-second expiration | `backend/src/routes/media.ts`, `backend/src/storage/media-storage.ts` | AWS SDK presigner unit test | Generated URL includes `X-Amz-Expires=3600`; no R2 network call | PASS (provider signing); BLOCKED (live R2) |
| Cloudinary `/sign-cloudinary`, evidence-feed folder and secret safety | R2 implementation retained | source inspection | Cloudinary is not configured; R2 uses a different response contract and does not return Cloudinary credentials | N/A (R2 alternative) |
| Typed evidence card with required identity/time/media/caption semantics | `frontend/src/EvidencePostCard.tsx`, `frontend/src/main.tsx` | typecheck, ESLint, Playwright and Lighthouse | `PostCardProps`, semantic article/header/time, username, caption alt, lazy image, keyboard button and pressed state; browser checks passed with no page console warnings/errors | PASS |

## Homework 5 — MCP Contracts

| Requirement | Implementation | Verification method | Actual result | Status |
| --- | --- | --- | --- | --- |
| Three exact tool names and annotations | `mcp-server/src/server.ts` | MCP protocol test | Names and read-only hints asserted; mutating tool marked non-read-only | PASS |
| Real browser accessibility tree with structured violations | `mcp-server/src/server.ts` | MCP protocol test using cached Chromium | Actual Chromium route audit passed and returned structured violations and ARIA snapshot | PASS |
| Mutating patch requires user approval, cannot approve itself | `mcp-server/src/server.ts`, `mcp-server/src/qa-agent.ts` | MCP patch tests and Vercel agent approval test | Server elicits user input; Vercel `needsApproval` blocks the call without approval; Gemini does not receive the mutator | PASS (enforcement code/tests) |
| Approved patch modifies only authorized current file | `mcp-server/src/server.ts`, `mcp-server/src/__tests__/patch-approval.test.ts` | unit tests | Approved fixture changed; stale, denied and traversal cases did not modify | PASS |
| Human approval does not expire or drift | `mcp-server/src/server.ts` | code and patch tests | Approval is signed, tied to exact patch hash/path and expires in five minutes | PASS |

## Homework 6 — CI/CD and Sentry

| Requirement | Implementation | Verification method | Actual result | Status |
| --- | --- | --- | --- | --- |
| Node 20 workflow, typecheck, lint, unit tests, build and E2E | `.github/workflows/ci.yml` | workflow inspection; local Node 22 clean install and full checks | Node 20 remains configured; AI SDK 6 and OpenAI provider 3 support Node 20; local check suite passes. No Linux run on the current changes | PASS (configuration/local); BLOCKED (Linux run) |
| Sentry initialization and browser tracing | `frontend/src/observability.ts` | frontend unit tests, typecheck, build | Sentry SDK configuration compiles and tracing is initialized from the app entry | PASS (local) |
| Core Web Vitals thresholds and units | `frontend/src/observability.ts`, `frontend/src/observability.test.ts` | frontend Vitest | LCP 2500 ms, INP 200 ms, CLS 0.1; measurement event contains value and unit | PASS (wiring); BLOCKED (real measurements) |
| Full-stack Linux workflow and GitHub CI result | `.github/workflows/ci.yml` | GitHub Actions lookup | Existing sprint-3 runs `50836024170` and `50836013481` failed only at the audit gate after test/build/E2E/MCP/secret steps passed; no run contains these local changes | BLOCKED (remote changes not published; Linux not locally run) |

## Verification Summary

- `npm ci --cache .npm-cache`: passed (582 packages added; 2 critical runtime advisories remain).
- `npm run typecheck`: passed.
- `npm run lint`: passed.
- `npm test`: **68 passed, 0 failed, 4 skipped** (backend 28 passed / 4 MongoDB skipped, frontend 17 passed, MCP 23 passed with cached Chromium).
- `npm run build`: passed.
- `npm run check:secrets`: passed, 102 files, 0 findings.
- Playwright E2E: **4 passed** using compatible cached Chromium 1254; all page errors and console warnings were asserted absent.
- Lighthouse: **100/100 accessibility**, actual local preview measurement; HTML/JSON reports are retained locally as generated verification artifacts and excluded from source commits.
- `npm audit --omit=dev`: **2 critical findings remain**, both through Mongoose 8 / MongoDB driver; 0 high, 0 moderate and 0 low. Fix requires Mongoose 9 major migration and is not applied.
- Remote sprint-1 and sprint-2 heads have no Actions runs. Sprint-3 prior runs `50836024170` and `50836013481` failed at the npm audit step after preceding CI checks passed. Local changes are not committed/pushed because `.git` is read-only and Git CLI credentials are unavailable.
- MongoDB integration tests require `MONGODB_TEST_URI` containing an isolated test/testing database name and a replica set. That variable is unset and port 27017 has no local listener; production data was not accessed.
- No live URLs, real service integrations, telemetry readings, or deployment were verified.

## Security, integration and browser notes

- Clean install: `npm ci --cache .npm-cache` passed after closing the running preview. It installed 582 packages. The updated tree removed `@openai/agents` and its vulnerable `tar` chain. `npm audit --omit=dev` now reports 2 critical entries and no high, moderate or low findings. Both entries resolve through direct `mongoose@8.24.15` and transitive `mongodb@6.20.0`; npm offers `mongoose@9.14.2`, a major upgrade. The critical MongoDB SRV DNS advisory matters if a deployment uses `mongodb+srv://` and an attacker can influence SRV DNS. The OIDC advisory is not applicable to current code because no MongoDB OIDC auth is configured. Do not claim the Mongoose major migration is applied.
- `MONGODB_TEST_URI` is unset and localhost:27017 has no listener. The four integration tests skip because the test file requires an explicitly isolated database URI containing `test` or `testing` and a replica set. No production database was contacted.
- The Playwright package expects Chromium revision 1260. This Windows profile only has revision 1254 cached. `npx.cmd playwright install chromium` remained silent while trying to fetch/install the new revision; the command was interrupted. The existing Chromium 1254 executable ran every E2E test and the MCP route audit successfully using `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH`.
- Lighthouse ran against the built frontend at `http://127.0.0.1:5173`; the final accessibility score is 100/100. Reports: `docs/lighthouse-report.report.html` and `docs/lighthouse-report.report.json`.
- Firebase, R2, Pusher, Sentry, MongoDB, OpenAI and Gemini credentials are absent. Unit tests verified R2 presigned expiry and Firebase 401 behavior; there was no live provider, DB, Sentry or model request.

## Remote branch content audit

Remote files were fetched from each existing branch. `sprint-1` has a frontend-only workspace and returns 404 for both `frontend/src/EvidencePostCard.tsx` and `backend/src/routes/media.ts`; it is missing Homework 4's current signed-media implementation. `sprint-2` contains the backend media route but returns 404 for `mcp-server/src/server.ts`; it is missing Homework 2/5 MCP source. `sprint-3` contains the full workspace and CI workflow but returns 404 for `frontend/src/ManDanDashboard.tsx`; it is missing the current Homework 3/6 dashboard source. The local full-stack workspace passed checks, but the three remote branch snapshots have not been independently built/tested. Preserve each branch head and integrate with non-fast-forward merge commits after Git write access is restored; do not force-push.

Mongoose compatibility check: registry metadata shows Mongoose 8.24.15 is the latest Mongoose 8 release and its MongoDB dependency is `~6.20.0`. The critical SRV validation advisory is fixed only at MongoDB driver 7.8.0+, outside Mongoose 8's declared dependency range. An override would be an unsupported dependency combination, so the instructor's Mongoose 8 requirement and the critical advisory cannot both be resolved safely in this version line.
