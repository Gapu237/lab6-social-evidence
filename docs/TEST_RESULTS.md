# Lab 6 verification results

This file is updated after local verification. It distinguishes automated local tests from integrations requiring credentials.

## Final local run (2026-12-18)

- `npm ci --cache .npm-cache`: **passed**, 553 packages installed. npm reported 2 critical severity dependency findings.
- `npm.cmd run typecheck`: **passed** for backend, frontend and MCP server including MCP tests.
- `npm.cmd run lint`: **passed** for frontend and MCP server.
- `npm.cmd test`: final successful run covers backend 27 passed, 4 skipped (isolated MongoDB tests); frontend 13 passed; MCP 11 passed across 3 test files. The MCP tests cover planted fake-secret detection/redaction, tracked `.env` detection, unlabelled and nested interactive controls, workspace bounds, QA max-step and approval behavior, accessibility snapshot output handling, structured output, expected `isError: true`, and JSON-RPC errors.
- Playwright E2E: **3 passed** against the local production preview using installed Chromium 1254. Tests stub the API health endpoint to select offline local demo behavior; they cover synthetic post creation, image selection/preview/removal, Like and Share, login and registration, keyboard access, labels, dialog focus, `aria-pressed`, disabled moderator controls, and console/page errors. No browser errors or React warnings were observed. This is not a live Firebase or media upload test.
- `npm.cmd run build`: **passed** for backend, frontend and MCP server. The frontend emitted a 503.38 kB JavaScript chunk warning and Zod annotation comments that Rollup removes. Client asset secret-name scan passed for 2 assets.
- `npm.cmd run check:secrets`: **passed**; 78 files scanned, 0 findings, values redacted by design. Generated Chrome profiles from the copied Lab 5 video tooling are excluded from scans and the submission archive.
- MCP JSON-RPC subprocess: **passed** in the MCP Vitest suite. `tools/list` exposes both tools with input/output schemas, successful calls return `structuredContent`, out-of-workspace scans return `isError: true`, and unknown methods return a JSON-RPC error.
- `npm.cmd audit --omit=dev`: **failed** as expected; two critical dependency entries remain (`mongodb` and dependent `mongoose`). npm reports the SRV validation, timeout and OIDC advisories for the driver and offers Mongoose 9.13.6 as a breaking fix. The app intentionally remains on the required Mongoose 8 line; no forced fix or unsupported driver override was applied.
- `npm.cmd audit`: **failed** with the same two critical production findings; development dependencies do not add findings in this run.

The GitHub Actions workflow and CI-managed preview were not run because no GitHub remote could be created in this environment. The Playwright MCP package CLI was fetched through `npx` and its supported options inspected. A live QA subprocess was attempted: its default browser profile failed with `EPERM` under the protected user profile path; a workspace profile retry did not complete a browser inspection before it was stopped. Chrome DevTools MCP CLI options were inspected, but a browser with a remote debugging endpoint could not be started under the process policy. Thus the QA loop’s tool-selection/snapshot handling is verified with deterministic fake MCP clients, while live third-party snapshots, console/network observations and performance metrics remain unverified. Firebase, R2, MongoDB persistence and Pusher remain unverified. The private `.env` files are ignored and untracked, but Git history contains 158 tracked generated Chrome-profile files, including Cookies, Login Data and History databases in the Sprint 1 checkpoint. Their contents were not inspected, so credential exclusion from Git history cannot be confirmed. Do not push this history until the profile data is reviewed and sanitized; rewriting it would change the genuine Sprint 1 commit.

## Focused follow-up (2026-12-21)

- Backend media route tests: **28 passed, 4 skipped**. Includes the AWS SDK presigner check for the signed Content-Type and hashed ownership metadata headers and a maximum 300-second expiry using synthetic test credentials; no network request was made.
- Backend TypeScript check: **passed**.
- MCP tests: **12 passed**. Includes JSON-RPC tool discovery, structured results, new bounded source-file inspection and rejection of an out-of-workspace path.
- MCP TypeScript check and ESLint: **passed**.
- Local secret scan: **passed**, 78 files and 0 findings. This is a working-tree scan and does not certify historical Git blobs.
- Existing GitHub Actions run for main commit `06343f0` was inspected: `npm ci`, typecheck and lint passed, then `npm run test` failed; later steps were skipped. No corrective remote commit or workflow run occurred in this session.
- The local workspace package lock contains Linux Rollup and esbuild optional package entries. A clean Linux `npm ci` was not run here.

## Integration status

- Firebase Authentication: not verified against a real Firebase project; local demo mode only.
- Cloudflare R2 upload: not verified; no R2 credentials/bucket available.
- MongoDB persistence: isolated database integration tests skip unless a safe test URI is configured; not verified against a live deployment.
- Pusher: not verified against a real app/channel; demo updates are local.
- Playwright MCP and Chrome DevTools MCP: deterministic QA loop tests use fake clients. Live third-party MCP server execution requires the MCP packages, browser and local server configuration.
- GitHub Actions: workflow source exists, but no remote run is claimed before a repository is available.

## Security

`npm audit --omit=dev` reports critical advisories in the Mongoose 8 / MongoDB driver dependency chain. The instructor's Mongoose 8 requirement has not been changed or bypassed with a forced major upgrade. Production readiness is not claimed until a compatible fix is available and verified.
