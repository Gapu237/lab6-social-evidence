# Lab 6 ΓÇö Sprint 2

Student: ├éu Gia Ph├║c (24521368)

## Exercises 1.1 and 1.2 ΓÇö Signed Media Upload

This grading snapshot retains Sprint 1 and includes the Express 5 backend, strict Mongoose 8 schema, Firebase Admin token verification, Zod size/MIME validation, R2-compatible signed PUT URL (300 seconds), uploaded object ownership and binary-signature checks, persistent post API, image preview/progress/cancellation, and Pusher delta publishing.

- POST /api/v2/media/sign
- POST /api/v2/posts
- GET /api/v2/posts

## Setup

```powershell
npm ci
Copy-Item frontend/.env.example frontend/.env
Copy-Item backend/.env.example backend/.env
npm run dev
```

Open http://localhost:5173. Blank credentials enable the synthetic frontend demo. See the original final [README](https://github.com/Gapu237/lab6-social-evidence/blob/main/README.md) for Firebase, MongoDB, R2 and Pusher setup. Keep private credentials on the backend only.

```powershell
npm run typecheck
npm run lint
npm test
npm run build
npm exec --workspace frontend -- playwright install chromium
npm run test:e2e
```

Tests are retained from the final submission and have not been rerun on this reconstructed branch. External service integrations remain unverified. The original verification recorded two critical Mongoose/MongoDB dependency audit findings and four skipped database tests; this is not production-ready.

## Snapshot provenance

Reconstructed from the clean final main commit for grading, not a historical Sprint 2 checkpoint. Sprint 3 MCP server, QA agent and CI additions are excluded. Main and sprint-3 remain unchanged.
