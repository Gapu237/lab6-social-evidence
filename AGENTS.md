# Repository guidance

## Architecture

- `frontend/` is the React 19, TypeScript, Vite client. It contains the social feed, Firebase modular auth, native `FormData` handling, direct media upload, Pusher delta subscription, Vitest tests and Playwright browser tests.
- `backend/` is the Express 5 and TypeScript API. Firebase Admin verifies Bearer tokens; Zod validates input; Mongoose 8 persists strict post metadata; the R2 S3 adapter signs PUTs and verifies uploaded objects; Pusher publishes post deltas.
- `mcp-server/` is a standalone TypeScript MCP server and bounded QA agent. MCP stdio output is reserved for JSON-RPC. Diagnostics go to stderr.
- `docs/` contains local verification reports, submission docs, test results and the skills reflection.

## Installation and commands

Use Node.js 22 and npm. Run `npm ci`, then `npm run dev` for the frontend and API, `npm run mcp:build` followed by `npm run mcp:stdio` for the MCP server, and configure MCP subprocesses before `npm run mcp:qa`. See `README.md` for exact PowerShell commands and `.env.example` files.

Useful checks: `npm run typecheck`, `npm run lint`, `npm run test`, `npm run test:e2e --workspace frontend`, `npm run build`, `npm run mcp:test`, `npm run check:secrets`, and `npm audit --omit=dev`.

## TypeScript and runtime schemas

- Keep `strict`, `noUncheckedIndexedAccess` and `exactOptionalPropertyTypes` enabled in TypeScript projects.
- Validate untrusted HTTP, environment, MCP and browser event data at runtime with Zod. Do not cast unvalidated request data into trusted domain types.
- Use explicit interfaces/types at service boundaries and stable MongoDB `_id` values for feed keys.

## Security boundaries

- Never commit `.env` files or credentials. `.env.example` files may contain names and non-secret placeholders only.
- Firebase Admin credentials, R2 access keys, MongoDB URLs and Pusher server secrets stay on the backend. Browser Firebase config may contain public identifiers only.
- API post creation derives `authorUid` from the verified ID token. Do not accept user identity or arbitrary media URLs from request bodies.
- Direct upload requests bind content type and size; accept JPEG, PNG and WebP only, at most 5 MB, and verify ownership, object headers, size and magic bytes before persistence.
- Local demo and test authentication must remain isolated; it must never bypass production authorization.
- Moderator verification is separate from likes, shares and ordinary post creation.
- MCP filesystem tools are read-only and restricted to the project root. Never include secret values in logs, findings or tool output.

## Testing and observability

- Add regression tests for fixes. Use isolated test fixtures and test-only authentication; never point automated tests at real user data.
- Vitest covers backend/frontend/MCP unit logic. Playwright covers demo UI interactions and accessible states. MongoDB integration tests require an explicitly isolated `MONGODB_TEST_URI`; report skipped integrations truthfully.
- Inspect browser console/page errors and React warnings in Playwright. Preserve stderr-only diagnostics for MCP stdio.
- Run TypeScript, lint, unit tests, Playwright, production build and security scan before submission. Do not hide failures or label mock/demo coverage as a live integration.

## Git and pull requests

- Preserve historical sprint checkpoints. Do not move a checkpoint branch to code that did not exist at that checkpoint.
- Keep Sprint 2 and Sprint 3 changes in separate commits when repository permissions allow it. Use meaningful commit messages and review `git diff --cached` before committing.
- Never force-push or rewrite an existing remote history. Keep submission repository private unless its owner explicitly approves public visibility.
- PRs should describe user-facing changes, security impact, tests run, skipped integration tests and known audit findings.

## Human approval

- QA agent output is advisory. Suggested patches require explicit human review and approval before any source write.
- Human approval is required before changing auth boundaries, storage policy, moderator permissions, dependency major versions, or applying an agent-generated patch.

## Definition of done

- Requirements are implemented and documented; typecheck, lint, tests, browser checks, build and security scans have actual recorded results.
- No real credentials or temporary defects are in the submitted source/archive.
- Remaining critical vulnerabilities and unavailable service credentials are plainly disclosed; production readiness is not claimed while critical advisories remain.
