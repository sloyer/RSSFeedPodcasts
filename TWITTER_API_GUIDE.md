# Twitter / X Feed Integration Guide

## Overview

Official **X API v2** (pay-per-use) pulls a curated watchlist from `twitter_accounts`, upserts into `tweets`, and serves the app via the same multi-source pattern as news / podcasts / videos.

**Not RapidAPI.** Older docs that mention RapidAPI or a 1-minute cron are obsolete.

| Piece | Detail |
|-------|--------|
| Ingest (near-instant) | **Filtered Stream worker** → same `tweets` table ([`scripts/TWITTER_STREAM_WORKER.md`](./scripts/TWITTER_STREAM_WORKER.md)) |
| Ingest (fallback) | `lib/fetchTwitter.js` — user timeline + `since_id` via adaptive cron |
| Cron | `*/5` wake-ups; **hits X only on race live windows** or **hourly** off-day (backup if stream drops) |
| Manual | `POST /api/trigger-twitter-pull` (1/min client throttle) |
| Reads | `GET /api/tweets`, `GET /api/twitter/accounts` |
| Replies | `GET /api/tweet-replies?tweet_id=` — on-demand search, 30‑min cache (incl. empty) |
| Retention | Cron deletes tweets older than **48 hours** |

---

## Ops — spend cap (do this before relying on cron)

Pay-per-use bills ~**$0.005 per post returned** (profile reads ~$0.010). Search for replies is billed the same way.

1. Open [X Developer Console](https://developer.x.com/) → your app → **billing / credits**.
2. Buy credits (or enable auto-recharge) and set a **monthly spend cap** (recommend **$20–50** for this watchlist).
3. Confirm `TWITTER_API_KEY` + `TWITTER_API_SECRET` are set in Vercel.
4. Confirm `CRON_SECRET` matches what Vercel sends to `/api/cron-twitter`.

**Near-instant (recommended):** run [`workers/twitter-filtered-stream.mjs`](./workers/twitter-filtered-stream.mjs) on Fly/Railway. Rules are only `from:{watchlist} -is:retweet`. Tweets land in Supabase in ~seconds; the app keeps using `GET /api/tweets`. See [`scripts/TWITTER_STREAM_WORKER.md`](./scripts/TWITTER_STREAM_WORKER.md).

**Adaptive cron (fallback if the worker is down):**

- Wakes every 5 minutes; **hits X** only in a `race_events` live window, or hourly off-day.
- Pay-per-use stream has **no backfill** — cron covers gaps after disconnects.

Empty `since_id` pulls / unmatched stream time ≈ no post-read charge. Cost ≈ $0.005 × tweets delivered. Keep the X Console spend cap.

---

## One-time SQL

Run in Supabase (safe to re-run):

1. [`scripts/ensure_twitter_schema.sql`](./scripts/ensure_twitter_schema.sql) — columns + `tweet_replies` table  
2. [`scripts/add_twitter_cmxunfiltered.sql`](./scripts/add_twitter_cmxunfiltered.sql) — add `@CMXUnfiltered`  
   (`@JasonWeigandt` and `@kellenbrauer` are already tracked)

---

## Base URL

```
https://rss-feed-podcasts.vercel.app/api
```

---

## Endpoints

### Discovery

```http
GET /api/twitter/accounts
```

Returns active accounts with `username`, `account_name`, `avatar_url`, `tweet_count`, `latest_tweet_date`, `has_tweets`, `is_new`.

### Tweets

```http
GET /api/tweets?limit=20&offset=0
GET /api/tweets?accounts=pulpmx,CMXUnfiltered&limit=20
GET /api/tweets?search=supercross&limit=20
```

Fields include `text`, `image_url`, `quoted_tweet`, `like_count`, `retweet_count`, `reply_count`, `quote_count`, `tweet_url`, `posted_at`.

### Manual refresh

```http
POST /api/trigger-twitter-pull
```

### Replies (on-demand — costs search quota)

```http
GET /api/tweet-replies?tweet_id=1234567890&limit=20
```

- First hit (or after 30 min): X **recent search** `conversation_id:{id}`
- Empty threads are **cached as `[]`** so they are not re-searched every open
- Prefer opening replies only when the user expands a thread

### Cron (auth)

```http
GET /api/cron-twitter
Authorization: Bearer CRON_SECRET
```

---

## App usage

```javascript
// Settings
const accounts = await fetch('/api/twitter/accounts').then((r) => r.json());

// Feed
const selected = ['pulpmx', 'CMXUnfiltered', 'JasonWeigandt'];
const tweets = await fetch(
  `/api/tweets?accounts=${selected.join(',')}&limit=20`
).then((r) => r.json());

// Pull-to-refresh
await fetch('/api/trigger-twitter-pull', { method: 'POST' });

// Thread (only when user opens)
const replies = await fetch(
  `/api/tweet-replies?tweet_id=${tweet.twitter_id}`
).then((r) => r.json());
```

---

## Adding accounts

Insert into `twitter_accounts` (username without `@`). Example:

```sql
INSERT INTO twitter_accounts (username, display_name, is_active)
VALUES ('SomeHandle', 'Display Name', true)
ON CONFLICT (username) DO UPDATE SET is_active = true;
```

Next cron/manual pull resolves `twitter_user_id` via `GET /2/users/by` and starts `since_id` polling.

---

## Cost tips

| Do | Don't |
|----|--------|
| Adaptive cron (5‑min race / hourly idle) + `since_id` | Blind 1‑min polling every day |
| Cache replies including empty | Re-search every UI open |
| Spend cap in X Console | Uncapped auto-recharge |
| Keep watchlist curated | Poll hundreds of accounts |

Env override is not required for the watchlist — it lives in Supabase `twitter_accounts.is_active`.
