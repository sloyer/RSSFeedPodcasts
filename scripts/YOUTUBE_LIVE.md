# YouTube live detection

## One-time setup

Run in Supabase SQL editor:

[`add_youtube_live_columns.sql`](./add_youtube_live_columns.sql)

Without this, `/api/youtube/live` still works but cannot cache (burns quota every cold call).

## Endpoints

Base: `https://rss-feed-podcasts.vercel.app`

```bash
# Cached snapshot (who's live + default watchlist) — cheap after SQL seed
curl "https://rss-feed-podcasts.vercel.app/api/youtube/live"

# Check one channel (5 min cache)
curl "https://rss-feed-podcasts.vercel.app/api/youtube/live?channel_id=UCnRtdFyCau444ZFg9jlLgLA"

# Check up to 5 channels
curl "https://rss-feed-podcasts.vercel.app/api/youtube/live?channel_ids=UCnRtdFyCau444ZFg9jlLgLA,UCvOh-WOBvelVw2akcAdjyMQ"

# Bypass cache
curl "https://rss-feed-podcasts.vercel.app/api/youtube/live?channel_id=UCnRtdFyCau444ZFg9jlLgLA&force=1"

# Refresh default watchlist now (~600 quota units)
curl "https://rss-feed-podcasts.vercel.app/api/youtube/live?refresh=watchlist"
```

## Watchlist (cron every 2 hours)

Default: Fuel TV Moto, Swap Moto Live, SuperMotocross, Monster Energy SX, Pro Motocross, Vital MX.

Override via Vercel env:

```
YOUTUBE_LIVE_WATCHLIST=UCxxx,UCyyy,UCzzz
```

Quota budget ≈ 6 channels × 100 × 12 runs/day = **7,200 units/day** (under typical 10k).
