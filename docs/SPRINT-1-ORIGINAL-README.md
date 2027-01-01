# Lab 6 ΓÇö Sprint 1

Student: ├éu Gia Ph├║c (24521368)

## Exercises 0.1 and 0.2 ΓÇö Social Evidence Feed

React 19, strict TypeScript, Zod, Firebase modular auth, native forms/dialogs, stable post keys, Pusher delta deduplication and accessible Like/Verify/Share controls. The EvidenceUploadForm previews images and creates synthetic session-only posts. Optional Pusher client consumes the existing post-created event schema; no external service is required for the demo. Moderator verification remains disabled.

## Run

```powershell
npm ci
Copy-Item frontend/.env.example frontend/.env
npm run dev
```

Open http://localhost:5173. Use blank Firebase/Pusher config for demo mode. Configure only public client values in the frontend environment file when needed.

```powershell
npm run typecheck
npm run lint
npm test
npm run build
npm exec --workspace frontend -- playwright install chromium
npm run test:e2e
```

Run E2E with the site running. Tests are retained from the final submission and have not been rerun on this reconstructed branch. Live Firebase and Pusher integrations remain unverified.

## Snapshot provenance

This is a reconstructed grading snapshot made from the clean final main commit, not a historical Sprint 1 checkpoint. Sprint 2 direct-storage pipeline and Sprint 3 MCP/CI are excluded; the local demo form is restored. The original final submission remains unchanged on main and sprint-3.
