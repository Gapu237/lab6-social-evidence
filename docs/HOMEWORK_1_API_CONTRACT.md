# Homework 1 API contract (provisional)

The teacher's Part 2 Slide 30 contract has not been supplied. Routes and response bodies below reflect the current implementation and must be reconciled with that contract before submission.

## GET /api/health

200 JSON: `{ "status": "ok", "service": "himass-telemetry-api" }`. This reports process health, not database readiness.

## GET /api/v2/reels?limit=20&page=1

Zod accepts `limit` 1–100 (default 20) and `page` >=1 (default 1). Returns `{ items, page, limit, total }`, newest first. Invalid query returns 400.

## GET /api/v2/reels/:id

Requires a 24-character hexadecimal ObjectId. Returns `{ item }`; malformed IDs return 400 and absent reels return 404.

## PATCH /api/v2/reels/:id/endorse

Body: `{ "voterHash": "<64 hexadecimal characters>" }`. A transaction creates an AppealSignature under unique `{ reelId: 1, voterHash: 1 }` and increments Reel.endorseCount with `$inc`. Returns `{ "endorseCount": n }`; duplicate E11000 returns 409; malformed request returns 400; missing reel returns 404.

### Identity limitation

The browser creates a random token and stores it in localStorage. The token is caller-controlled, can be reset, and does not authenticate a person. The unique index prevents repeated use of the same token, not multiple endorsements by one person. Treat the current voterHash contract as a prototype only.

## Data classification

Synthetic records are explicitly labeled and are not match evidence. The official publisher notice dated September 23, 2026 reports its own investigation findings and sanctions; the application does not contain the underlying game telemetry, source video, or raw replay. [Official PUBG notice](https://www.pubg.com/vi/news/11155?category=notice). [VnExpress report](https://e.vnexpress.net/news/sports/other-sports/vietnam-s-pubg-players-himass-tanvuu-banned-for-life-over-korean-gamer-s-stream-sniping-accusation-5124104.html) provides secondary timeline context. No claims about innocence or wrongdoing beyond attributed source statements are encoded as application data.
