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
| Exercise 2.1 | TypeScript MCP server and two structured audit tools | Implemented using `@modelcontextprotocol/server` 2.6.0 and `zod/v4` |
| Exercise 2.2 | 20-step QA loop, Playwright/Chrome DevTools stdio integration, patch approval gate | Implemented; live third-party MCP/browser session unverified |
| Exercise 3.1 | Repository agent guidance and GitHub Actions checks | Implemented; Actions execution requires a remote push |
| Exercise 3.2 | Six skill areas reflection | Implemented in `docs/exercise-3.2-career-skills.md` |
| Sprint 3 | Audit tools, QA agent, CI, skills and regression fixtures | Implemented locally; commits/push blocked by filesystem/auth constraints |

The provided Part 2 slides 23–27 were not supplied, so exact reference-code compliance is not asserted.
