# Lab 6 requirements checklist

Status uses the source and automated checks in this workspace. External services without credentials are marked unverified.

| Area | Requirement | Status |
| --- | --- | --- |
| Exercise 0.1 | React 19, strict TypeScript, Zod auth, Firebase modular API, listener cleanup, accessible dialogs/forms, public-only client config | Implemented in Sprint 1; retained |
| Exercise 0.2 | Browser FormData, stable `_id`, semantic actions, Pusher delta deduplication and cleanup | Implemented in Sprint 1; retained |
| Exercise 1.1 | R2 compatible signing, direct upload, metadata-only MongoDB persistence | Implemented in Sprint 2; external R2/Mongo credentials unverified |
| Exercise 1.2 | Express 5, strict Mongoose 8 post schema, Bearer auth, MIME/size/signature/object ownership checks | Implemented in Sprint 2; two critical audit findings remain |
| Sprint 1 | Social Evidence Feed, synthetic demo labels, separate disabled moderator action | Implemented; browser tests included |
| Sprint 2 | Signed media pipeline, upload UI/progress/cancel, persistent posts, Pusher server/client path | Implemented; external integrations unverified |
| Exercise 2.1 | Typed `scan_env_secrets`, `audit_wcag_route`, and `propose_a11y_patch` tools | Implemented using MCP SDK 2.6.0 and Zod; secret scan uses regex + AST; route tool uses real Playwright ARIA snapshots; patch tool uses expiring, hash-bound MCP user elicitation before restricted writes |
| Exercise 2.2 | Bounded QA loop, Playwright/Chrome DevTools stdio integration, patch approval gate | 15-call cap in deterministic and Gemini paths; OpenAI SDK 0.25 supports `Agent` + `run(maxTurns: 15)` rather than named `ToolLoopAgent`/`isStepCount`; real model calls need credentials |
| Exercise 3.1 | Repository agent guidance and GitHub Actions checks | Implemented; Actions execution requires a remote push |
| Exercise 3.2 | Six skill areas reflection | Implemented in `docs/exercise-3.2-career-skills.md` |
| Sprint 3 | Audit tools, QA agent, CI, skills and regression fixtures | Implemented locally; commits/push blocked by filesystem/auth constraints |

| Homework 4 | R2 direct signing, Firebase auth, EvidencePostCard contract | R2 URL TTL is provider-signed at 3600 seconds; React card uses semantic time/image/buttons and an explicitly non-factual local verification control |
| Homework 5 | Three MCP contracts, Playwright route audit, approval-gated mutation | Implemented; local real-browser test is conditional on Chromium availability; missing browser is reported as skipped |
| Homework 6 | CI pipeline, Sentry/Web Vitals, Man Dan FC dashboard | Implemented locally with simulated football fixtures; actual GitHub run, Lighthouse score, and live sports/telemetry remain unverified |

The requested Man Dan FC streak tracker, Sentry/Core Web Vitals integration, and Lighthouse score evidence are not present in this repository. The existing application is the social evidence feed and reel API; these requirements need a supplied tracker baseline or a separately scoped product change. Slides 30, 31, and 32 were not found in the workspace.

The provided Part 2 slides 23–27 were not supplied, so exact reference-code compliance is not asserted.
