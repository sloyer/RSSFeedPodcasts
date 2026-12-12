# X Filtered Stream worker (near-instant tweets)

Always-on process that listens to X Filtered Stream and upserts into the same Supabase `tweets` table the app already reads. Latency ≈ a few seconds.

Vercel cron stays as **fallback** (hourly / race-day 5‑min) if the worker drops — pay-per-use stream has **no backfill**.

## Cost

Rules are **only** `from:{watchlist} -is:retweet`. You pay ~$0.005 per matching tweet delivered — same as timeline reads. Do **not** add keyword rules.

Keep your X Console **spend cap** ($20 is fine for this watchlist).

## Env

| Variable | Required |
|----------|----------|
| `TWITTER_API_KEY` | yes |
| `TWITTER_API_SECRET` | yes |
| `SUPABASE_URL` | yes |
| `SUPABASE_ANON_KEY` or `SUPABASE_SERVICE_ROLE_KEY` | yes |
| `PORT` | no (default 8080) |
| `RULE_SYNC_MS` | no (default 300000 — re-read watchlist every 5 min) |

## Local

```bash
# from repo root, with .env loaded
node workers/twitter-filtered-stream.mjs
# health: curl localhost:8080/health
```

## Fly.io (recommended)

```bash
# once
fly apps create moto-twitter-stream
fly secrets set -a moto-twitter-stream \
  TWITTER_API_KEY=... \
  TWITTER_API_SECRET=... \
  SUPABASE_URL=... \
  SUPABASE_ANON_KEY=...

# deploy FROM REPO ROOT (explicit --dockerfile avoids workers/workers path bug)
fly deploy --config workers/fly.toml --dockerfile workers/Dockerfile
```

If you omit `--dockerfile`, Fly uses `workers/Dockerfile` relative to the config dir (correct).  
If you pass `--dockerfile workers/Dockerfile` **and** the config also says `workers/Dockerfile`, paths double — fixed in `fly.toml` to `dockerfile = "Dockerfile"`.

`min_machines_running = 1` and `auto_stop_machines = false` keep the stream up. Shared-cpu 256MB is enough.

## Railway

New service → Dockerfile path `workers/Dockerfile` → root directory = repo root → set the same env vars → enable restart on failure.

## Verify

1. Worker logs: `Stream connected` + rule sync  
2. Post or wait for a watchlist tweet → row in `tweets` within seconds  
3. `GET /api/tweets` shows it  
4. `curl https://<worker>/health` → `"connected": true`

## Adding accounts

Insert into `twitter_accounts` (`is_active=true`). Worker re-syncs rules within `RULE_SYNC_MS` (or restart).
