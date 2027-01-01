# Exercise 3.2 – Web developer skills in Lab 6

This reflection describes skills visible in the repository; it does not infer hiring outcomes or make unsupported career statistics.

## 1. Strict typing and runtime schemas

The frontend, Express API and MCP server use strict TypeScript settings. Zod validates authentication credentials, upload signing requests, API payloads, environment configuration and MCP tool input/output. This combines compile-time checks with validation of data arriving at runtime.

## 2. Modern component architectures

The React 19 client uses `createRoot`, focused components for stories, image upload and feed cards, native forms and dialogs, stable post identifiers and semantic controls. Effects own and clean up Firebase and Pusher subscriptions. Upload preview, progress and cancellation are encapsulated in the image upload flow.

## 3. Robust backend and security

Express 5 routes verify Firebase Admin ID tokens, derive authors from the verified identity, sign bounded R2 uploads, verify uploaded object properties and image signatures, then persist strict Mongoose post metadata. The MCP scanner confines reads to the workspace and redacts suspected secrets. Audit findings still block a production readiness claim until a compatible Mongoose 8 security path is available.

## 4. Automated CI/CD and observability

GitHub Actions installs from the lockfile and runs TypeScript, ESLint, Vitest, Playwright, production builds, MCP protocol checks, secret scanning and `npm audit`. Playwright captures browser console and page errors. CI intentionally exposes a failing vulnerability audit rather than suppressing it.

## 5. AI verification discipline

The QA runner supports a bounded Gemini model-driven loop and a deterministic offline fallback. It uses read-only MCP tools, is capped at 20 calls, and returns repair proposals without exposing a patch writer. Any future state-changing action requires explicit human approval. Model execution and live third-party MCP use remain unverified without credentials and a browser environment.

## 6. MCP tooling and accessibility

The custom stdio MCP server exposes `scan_env_secrets`, `audit_wcag_route`, and `propose_a11y_patch` with Zod schemas and structured results. Secret scanning uses regex and AST checks, and the route auditor launches headless Chromium to collect a real ARIA snapshot. The patch tool requires an MCP user elicitation bound to the exact path and patch hash, with an expiring approval state, then restricts writes to source trees. The installed MCP SDK exposes `inputRequired.elicit`; this is the enforced approval mechanism. The installed OpenAI Agents SDK does not expose `ToolLoopAgent` or `isStepCount`; its supported `Agent`/`run` API uses `maxTurns: 15` plus a 15-call guard. Gemini remains a separate read-only path.
