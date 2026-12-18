# Homework 1 demonstration guide

## Start

```powershell
cd C:\Users\ADMIN\lab5-fullstack
npm.cmd install --cache .\.npm-cache
npm.cmd run dev
```

Open <http://localhost:5173>. `API CONNECTED` means the frontend reached the API health endpoint. Reel data requires MongoDB; synthetic preview is development-only and does not persist endorsements.

## Generate synthetic demo clips

After locally installed FFmpeg and FFprobe are accessible to PowerShell:

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\generate-synthetic-videos.ps1
```

The script creates a System.Drawing PNG watermark and overlays it on animated `testsrc2`. It validates H.264, yuv420p, 720x1280, 60/1 FPS, 600 frames, 10-second duration, and nonzero size before publishing each file. No videos have been generated in the current sandbox because Winget executable access is blocked.

## Seed development fixtures

Only after all video files exist:

```powershell
$env:NODE_ENV = 'development'
npm.cmd run seed --workspace backend
```

Seed preflights all files before DB connection, updates only exact synthetic title/source matches, changes only videoUrl on existing fixtures, preserves IDs and endorsement counts, and deletes nothing.

## Verify

```powershell
npm.cmd run typecheck
npm.cmd test
npm.cmd run build
npm.cmd audit --cache .\.npm-cache
npm.cmd run diagnose-db --workspace backend
```

For MongoDB integration tests, configure `MONGODB_TEST_URI` only for a separate replica-set database with `test` in the database name. Never point it at the application DB.

## Presentation cautions

- Mark every demo clip/data fixture as synthetic; synthetic video is not player footage.
- No raw game telemetry, replay, or player footage is included.
- Current browser voterHash is mutable and not a verified person identity.
- Do not publicly deploy until the two critical audit findings are resolved.
- The API contract remains provisional pending the teacher's Slide 30 specification.
