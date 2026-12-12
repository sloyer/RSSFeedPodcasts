# Twitter / X Feed Integration Guide

## Overview

Official **X API v2** (pay-per-use) pulls a curated watchlist from `twitter_accounts`, upserts into `tweets`, and serves the app via the same multi-source pattern as news / podcasts / videos.

**Not RapidAPI.** Older docs that mention RapidAPI or a 1-minute cron are obsolete.

| Piece | Detail |
|-------|--------|
| Ingest | `lib/fetchTwitter.js` — user timeline + `since_id` |
| Cron | `GET /api/cron-twitter` every **hour** (`0 * * * *`) |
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

**Why we burned credits before:** a **1-minute** cron × ~18 accounts. This watchlist only posts ~20–30 tweets/day total, so we poll **hourly**.

Empty `since_id` pulls return no posts → little/no post-read charge. Cost scales with how active the watchlist is. Pull-to-refresh (`POST /api/trigger-twitter-pull`) still works for near-live.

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
| Hourly (or slower) cron + `since_id` | 1‑min or */15 cron |
| Cache replies including empty | Re-search every UI open |
| Spend cap in X Console | Uncapped auto-recharge |
| Keep watchlist curated | Poll hundreds of accounts |

Env override is not required for the watchlist — it lives in Supabase `twitter_accounts.is_active`.
