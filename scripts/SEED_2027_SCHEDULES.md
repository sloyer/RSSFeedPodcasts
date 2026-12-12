# 2027 Schedule Seeds + Arenacross

Run these in the **Supabase SQL editor** in order:

1. [`add_2027_race_events.sql`](./add_2027_race_events.sql) — replaces Live-tab `race_events` (SX / Pro MX / SMX)
2. [`add_2027_ama_schedules.sql`](./add_2027_ama_schedules.sql) — replaces `schedules` rows for `supercross`, `promx`, `smx` only
3. [`add_2027_mxgp_schedules.sql`](./add_2027_mxgp_schedules.sql) — replaces `mxgp` schedule rows
4. [`add_arenacross_schedule.sql`](./add_arenacross_schedule.sql) — adds `arenacross` to CHECK + Partzilla 2026–27 season  
   Source: https://www.partzillaarenacross.com/schedule

## App endpoints (unchanged paths)

| UI | Endpoint |
|----|----------|
| Live tab AMA windows | `GET /api/race-schedule` |
| Schedule tabs | `GET /api/schedules/{supercross\|promx\|smx\|mxgp\|arenacross}` |
| Results (history OK) | `GET /api/race-results/events?series=smx&season=2026` |
| Arenacross results | `GET /api/race-results/*?series=arenacross` |

Schedule responses now include `start_datetime_utc` (ISO). Clients should format that in the **device timezone**. `start_time_akst` remains for older builds.

## Notes

- SMX 2027 playoff venues are TBA (`is_tbd=true` in `race_events`).
- Arenacross ResultsMX is behind Anubis bot protection; the scraper uses Playwright when plain fetch fails. On failure the API returns `webview_url` → Partzilla results.
- Race results default season is **2027**; pass `?season=2026` for historical viewing.
